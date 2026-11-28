import assert from "node:assert/strict";
import test from "node:test";
import {
  buildReport, differenceHash, hammingDistance, MAX_FILE_BYTES,
  MAX_TOTAL_BYTES, photoFormat, selectFiles, sha256,
} from "../photosort/static/engine.mjs";

const item = (name, digest, size, visual) => ({name, digest, size, visual});

test("SHA-256 depends only on bytes", async () => {
  const text = new TextEncoder();
  assert.equal(await sha256(text.encode("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.notEqual(await sha256(text.encode("abc")), await sha256(text.encode("abd")));
});

test("validates filenames, individual size and total scan budget", () => {
  const files = [
    {name: "Lake.JPG", size: 84},
    {name: "fake.svg", size: 24},
    {name: "empty.png", size: 0},
    {name: "large.webp", size: MAX_FILE_BYTES + 1},
  ];
  const result = selectFiles(files);
  assert.deepEqual(result.eligible, files.slice(0, 1));
  assert.deepEqual(result.skipped.map(row => row.name), ["fake.svg", "empty.png", "large.webp"]);
  const big = {name: "large.png", size: MAX_FILE_BYTES};
  assert.throws(() => selectFiles(Array(121).fill(big)), /120 photos/);
  assert.throws(() => selectFiles(Array(Math.floor(MAX_TOTAL_BYTES / MAX_FILE_BYTES) + 1).fill(big)), /180 MiB/);
});

test("detects supported file signatures regardless of the extension", () => {
  assert.equal(photoFormat(Uint8Array.from([255, 216, 255])), "image/jpeg");
  assert.equal(photoFormat(Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])), "image/png");
  assert.equal(photoFormat(new TextEncoder().encode("RIFF0000WEBP")), "image/webp");
  assert.equal(photoFormat(new TextEncoder().encode("<svg>")), null);
});

function ramp(descending) {
  return Uint8Array.from({length: 9 * 8 * 4}, (_, i) => {
    if (i % 4 === 3) return 255;
    const column = Math.floor(i / 4) % 9;
    return (descending ? 8 - column : column) * 31;
  });
}

test("luminance comparisons produce a 64-bit hash", () => {
  const down = differenceHash(ramp(true));
  const up = differenceHash(ramp(false));
  assert.equal(down, (1n << 64n) - 1n);
  assert.equal(up, 0n);
  assert.equal(hammingDistance(down, up), 64);
});

test("exact groups account only for extra copies", () => {
  const a = item("A.jpg", "same", 420, 0n);
  const copy = item("B.jpg", "same", 420, 0n);
  const visual = item("A-edit.jpg", "different", 560, 1n);
  const report = buildReport([visual, copy, a], 1);
  assert.deepEqual(report.exact, [[a, copy]]);
  assert.equal(report.exactCopies, 1);
  assert.equal(report.exactBytes, 420);
  assert.deepEqual(report.similar, [{members: [visual, a], maxDistance: 1}]);
});

test("complete-link avoids a transitive bridge", () => {
  const a = item("A", "a", 10, 0b000n);
  const b = item("B", "b", 20, 0b001n);
  const c = item("C", "c", 30, 0b011n);
  for (const records of [[a, b, c], [c, b, a]]) {
    assert.deepEqual(buildReport(records, 1).similar, [{members: [a, b], maxDistance: 1}]);
  }
  assert.deepEqual(buildReport([b, c, a], 2).similar, [{members: [a, b, c], maxDistance: 2}]);
});

test("cutoff zero still distinguishes look-alikes from identical files", () => {
  const a = item("a", "a", 10, 0n);
  const b = item("b", "b", 20, 0n);
  const report = buildReport([a, b], 0);
  assert.deepEqual(report.exact, []);
  assert.equal(report.similar[0].maxDistance, 0);
  assert.equal(report.exactBytes, 0);
  assert.throws(() => buildReport([a, b], 17), /0 to 16/);
});

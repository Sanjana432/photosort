export const DEFAULT_DISTANCE = 8;
export const MAX_DISTANCE = 16;
export const MAX_FILES = 120;
export const MAX_FILE_BYTES = 18 * 1024 ** 2;
export const MAX_TOTAL_BYTES = 180 * 1024 ** 2;
export const MAX_PIXELS = 24_000_000;

const imageExtension = /\.(?:jpe?g|png|webp)$/i;

export function selectFiles(files) {
  if (files.length > MAX_FILES) throw new RangeError(`Choose at most ${MAX_FILES} photos per scan.`);
  const eligible = [];
  const skipped = [];
  let total = 0;
  for (const file of files) {
    if (!imageExtension.test(file.name)) {
      skipped.push({name: file.name, reason: "Choose a JPEG, PNG, or WebP."});
    } else if (file.size === 0 || file.size > MAX_FILE_BYTES) {
      skipped.push({name: file.name, reason: "The file is empty or exceeds 18 MiB."});
    } else {
      total += file.size;
      eligible.push(file);
    }
  }
  if (total > MAX_TOTAL_BYTES) throw new RangeError("Choose photos totaling at most 180 MiB.");
  return {eligible, skipped};
}

export async function sha256(bytes) {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export function photoFormat(bytes) {
  const png = [137, 80, 78, 71, 13, 10, 26, 10];
  if (png.every((byte, i) => bytes[i] === byte)) return "image/png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  const riff = [82, 73, 70, 70];
  const webp = [87, 69, 66, 80];
  if (riff.every((byte, i) => bytes[i] === byte) && webp.every((byte, i) => bytes[i + 8] === byte)) return "image/webp";
  return null;
}

function luma(pixels, offset) {
  return 299 * pixels[offset] + 587 * pixels[offset + 1] + 114 * pixels[offset + 2];
}

export function differenceHash(pixels) {
  if (pixels.length !== 9 * 8 * 4) throw new RangeError("dHash needs a 9 × 8 RGBA image.");
  let bits = 0n;
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const offset = (row * 9 + col) * 4;
      bits = (bits << 1n) | BigInt(luma(pixels, offset) > luma(pixels, offset + 4));
    }
  }
  return bits;
}

export function hammingDistance(a, b) {
  let diff = BigInt.asUintN(64, a ^ b);
  let count = 0;
  while (diff) {
    diff &= diff - 1n;
    count++;
  }
  return count;
}

function visualGroups(unique, cutoff) {
  const groups = [];
  // Compare a candidate with every member so unrelated photos cannot join via a bridge.
  for (const photo of unique) {
    let assigned = false;
    for (const group of groups) {
      const distances = group.members.map(member => hammingDistance(photo.visual, member.visual));
      const farthest = Math.max(...distances);
      if (farthest <= cutoff) {
        group.members.push(photo);
        group.maxDistance = Math.max(group.maxDistance, farthest);
        assigned = true;
        break;
      }
    }
    if (!assigned) groups.push({members: [photo], maxDistance: 0});
  }
  return groups.filter(group => group.members.length > 1);
}

function byName(a, b) {
  if (a.name !== b.name) return a.name < b.name ? -1 : 1;
  if (a.digest !== b.digest) return a.digest < b.digest ? -1 : 1;
  return 0;
}

export function buildReport(scanned, cutoff = DEFAULT_DISTANCE) {
  if (!Number.isInteger(cutoff) || cutoff < 0 || cutoff > MAX_DISTANCE) {
    throw new RangeError("Choose a similarity cutoff from 0 to 16 bits.");
  }
  const byDigest = new Map();
  for (const photo of [...scanned].sort(byName)) {
    if (!byDigest.has(photo.digest)) byDigest.set(photo.digest, []);
    byDigest.get(photo.digest).push(photo);
  }

  const exact = [...byDigest.values()].filter(group => group.length > 1);
  const distinct = [...byDigest.values()].map(group => group[0]);
  const similar = visualGroups(distinct, cutoff);
  return {
    exact,
    similar,
    exactCopies: exact.reduce((sum, group) => sum + group.length - 1, 0),
    exactBytes: exact.reduce((sum, group) => sum + group.slice(1).reduce((size, photo) => size + photo.size, 0), 0),
  };
}

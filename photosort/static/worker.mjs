import {differenceHash, MAX_PIXELS, photoFormat, sha256} from "./engine.mjs";

function canvas(width, height) {
  const bitmap = new OffscreenCanvas(width, height);
  const context = bitmap.getContext("2d", {willReadFrequently: width === 9});
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  return {bitmap, context};
}

async function inspect(file) {
  const bitmap = await createImageBitmap(file, {imageOrientation: "from-image"});
  try {
    if (bitmap.width * bitmap.height > MAX_PIXELS) throw new RangeError("Use images up to 24 megapixels.");
    const small = canvas(9, 8);
    small.context.imageSmoothingQuality = "high";
    small.context.drawImage(bitmap, 0, 0, 9, 8);
    const visual = differenceHash(small.context.getImageData(0, 0, 9, 8).data);
    const scale = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height));
    const preview = canvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
    preview.context.drawImage(bitmap, 0, 0, preview.bitmap.width, preview.bitmap.height);
    const thumbnail = await preview.bitmap.convertToBlob({type: "image/jpeg", quality: .84});
    return {visual, thumbnail, width: bitmap.width, height: bitmap.height};
  } finally {
    bitmap.close();
  }
}

async function scan(files) {
  const signatures = new Map();
  const scanned = [];
  const skipped = [];
  for (const [index, file] of files.entries()) {
    try {
      const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      if (!photoFormat(header)) throw new RangeError("The file contents are not JPEG, PNG, or WebP.");
      const digest = await sha256(await file.arrayBuffer());
      let signature = signatures.get(digest);
      if (!signature) {
        signature = await inspect(file);
        signatures.set(digest, signature);
      }
      scanned.push({id: index, name: file.name, size: file.size, digest, ...signature});
    } catch (error) {
      const reason = error instanceof RangeError ? error.message : "Could not read or decode this photo.";
      skipped.push({name: file.name, reason});
    }
    self.postMessage({type: "progress", done: index + 1, total: files.length});
  }
  self.postMessage({type: "complete", scanned, skipped});
}

self.addEventListener("message", async event => {
  try {
    if (!globalThis.crypto?.subtle || typeof OffscreenCanvas === "undefined" || typeof createImageBitmap !== "function") {
      throw new Error("Use a current browser with worker-based image processing.");
    }
    await scan(event.data.files);
  } catch (error) {
    self.postMessage({type: "error", message: error.message});
  }
}, {once: true});

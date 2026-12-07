import {buildReport, selectFiles} from "./engine.mjs";
import {makeSamples} from "./samples.mjs";

const byId = id => document.getElementById(id);
const scanner = byId("scanner");
const filesInput = byId("files");
const choose = byId("choose");
const demo = byId("demo");
const cancel = byId("cancel");
const status = byId("status");
const progress = byId("progress");
const results = byId("results");
const threshold = byId("threshold");
const exactFilter = byId("exact-filter");
const similarFilter = byId("similar-filter");
const number = new Intl.NumberFormat("en", {maximumFractionDigits: 1});
const previews = new Map();

let worker;
let job = 0;
let busy = false;
let scanned = [];
let skipped = [];
let selection = 0;
let view = "exact";
let source = "";

function message(text, error = false) {
  status.textContent = text;
  status.dataset.error = String(error);
}

function running(value) {
  busy = value;
  scanner.dataset.scanning = String(value);
  choose.disabled = value;
  demo.disabled = value;
  cancel.hidden = !value;
  progress.hidden = !value;
}

function release() {
  for (const url of previews.values()) URL.revokeObjectURL(url);
  previews.clear();
  results.hidden = true;
  scanned = [];
  skipped = [];
  byId("groups").replaceChildren();
  byId("skipped-list").replaceChildren();
}

function stop() {
  job++;
  worker?.terminate();
  worker = undefined;
  running(false);
}

function bytes(size) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 ** 2) return `${number.format(size / 1024)} KiB`;
  return `${number.format(size / 1024 ** 2)} MiB`;
}

function el(tag, value, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value != null) node.textContent = value;
  return node;
}

function thumbnail(photo) {
  if (!previews.has(photo.digest)) previews.set(photo.digest, URL.createObjectURL(photo.thumbnail));
  const frame = el("figure", null, "photo");
  const image = el("img");
  image.src = previews.get(photo.digest);
  image.alt = "";
  image.loading = "lazy";
  const caption = el("figcaption");
  caption.append(el("strong", photo.name), el("span", `${photo.width} × ${photo.height} · ${bytes(photo.size)}`));
  frame.append(image, caption);
  return frame;
}

function renderGroup(photos, index, distance) {
  const group = el("article", null, "group");
  const heading = view === "exact" ? `Exact group ${index + 1}` : `Looks-alike group ${index + 1}`;
  const description = view === "exact" ? `${photos.length} files with identical bytes · ${bytes(photos.slice(1).reduce((sum, photo) => sum + photo.size, 0))} in extra copies`
    : `${photos.length} distinct files · farthest pair differs by ${distance} of 64 bits`;
  group.append(el("h3", heading), el("p", description));
  const gallery = el("div", null, "thumbs");
  gallery.append(...photos.map(thumbnail));
  group.append(gallery);
  return group;
}

function render(report = buildReport(scanned, threshold.valueAsNumber)) {
  byId("copies").textContent = report.exactCopies;
  byId("space").textContent = bytes(report.exactBytes);
  byId("similar-count").textContent = report.similar.length;
  exactFilter.setAttribute("aria-pressed", view === "exact");
  similarFilter.setAttribute("aria-pressed", view === "similar");
  byId("distance-control").hidden = view !== "similar";
  byId("distance-value").textContent = `${threshold.value} bits`;
  const groups = view === "exact"
    ? report.exact.map((group, i) => renderGroup(group, i))
    : report.similar.map((group, i) => renderGroup(group.members, i, group.maxDistance));
  byId("guide").textContent = view === "exact"
    ? "These groups have the same file contents. The space estimate keeps one copy per group."
    : "Each pair in a group is within the current tolerance. Look at the photos before deciding which to keep.";
  const empty = view === "exact"
    ? "No identical files were found."
    : "No look-alike groups at this tolerance. Try a higher value to broaden the review.";
  byId("groups").replaceChildren(...(groups.length ? groups : [el("p", empty, "empty")]));
}

function complete(rows, issues) {
  scanned = rows;
  skipped.push(...issues);
  const report = buildReport(scanned, threshold.valueAsNumber);
  view = !report.exact.length && report.similar.length ? "similar" : "exact";
  byId("scope").textContent = `${source} · ${scanned.length} of ${selection} photos analyzed`;
  const details = byId("skipped");
  details.hidden = !skipped.length;
  details.open = !scanned.length && skipped.length > 0;
  byId("skipped-title").textContent = `${skipped.length} skipped ${skipped.length === 1 ? "file" : "files"}`;
  byId("skipped-list").replaceChildren(...skipped.map(({name, reason}) => el("li", `${name} · ${reason}`)));
  render(report);
  results.hidden = false;
  message(scanned.length ? `Scan complete. ${scanned.length} ${scanned.length === 1 ? "photo" : "photos"} analyzed.` : "No photos could be analyzed. Check the skipped files below.", !scanned.length);
  stop();
}

function scan(photos, label) {
  const validation = selectFiles(photos);
  release();
  skipped = validation.skipped;
  selection = photos.length;
  source = label;
  if (!validation.eligible.length) {
    complete([], []);
    return;
  }

  const current = ++job;
  progress.max = validation.eligible.length;
  progress.value = 0;
  running(true);
  message(`Scanning ${validation.eligible.length} photos on this device…`);
  worker = new Worker(new URL("./worker.mjs", import.meta.url), {type: "module"});
  worker.addEventListener("message", ({data}) => {
    if (current !== job) return;
    if (data.type === "progress") progress.value = data.done;
    if (data.type === "complete") complete(data.scanned, data.skipped);
    if (data.type === "error") {
      stop();
      message(data.message, true);
    }
  });
  worker.addEventListener("error", () => {
    if (current !== job) return;
    stop();
    message("The scan could not start. Open PhotoSort at its localhost address and try again.", true);
  });
  worker.postMessage({files: validation.eligible});
}

function importFiles(files) {
  if (!files.length || busy) return;
  try {
    scan([...files], "Selected photos");
  } catch (error) {
    stop();
    message(error.message, true);
  }
}

choose.addEventListener("click", () => filesInput.click());
filesInput.addEventListener("change", () => {
  importFiles(filesInput.files);
  filesInput.value = "";
});
demo.addEventListener("click", async () => {
  const preparing = ++job;
  release();
  progress.removeAttribute("value");
  running(true);
  message("Preparing 7 synthetic sample photos…");
  try {
    const samples = await makeSamples();
    if (preparing === job) scan(samples, "Synthetic sample photos");
  } catch (error) {
    if (preparing !== job) return;
    stop();
    message(error.message, true);
  }
});
cancel.addEventListener("click", () => {
  stop();
  release();
  message("Scan canceled.");
  choose.focus();
});
byId("clear").addEventListener("click", () => {
  release();
  message("Scan cleared.");
  choose.focus();
});

for (const [button, mode] of [[exactFilter, "exact"], [similarFilter, "similar"]]) {
  button.addEventListener("click", () => {
    view = mode;
    render();
  });
}
threshold.addEventListener("input", () => render());

window.addEventListener("dragover", event => {
  if (!event.dataTransfer.types.includes("Files")) return;
  event.preventDefault();
  scanner.dataset.drag = !busy && scanner.contains(event.target);
  event.dataTransfer.dropEffect = scanner.dataset.drag === "true" ? "copy" : "none";
});
scanner.addEventListener("dragleave", event => {
  if (!scanner.contains(event.relatedTarget)) scanner.dataset.drag = "false";
});
window.addEventListener("drop", event => {
  if (!event.dataTransfer.files.length) return;
  event.preventDefault();
  scanner.dataset.drag = "false";
  if (scanner.contains(event.target)) importFiles(event.dataTransfer.files);
});

/**
 * Copies files that libraries load at runtime (WASM, workers, fonts, language data)
 * into public/vendor/, so they are served from Pliego's own domain (no third-party CDN).
 * Each folder carries the package version, so a dependency update busts the cache.
 * Runs before `dev` and `build`. The output is git-ignored.
 */
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public", "vendor");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

function pkg(name) {
  // Some packages do not export package.json, so look it up in node_modules directly.
  const dir = join(root, "node_modules", name);
  return { dir, version: JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).version };
}

const copied = [];
function copy(from, to) {
  mkdirSync(dirname(join(out, to)), { recursive: true });
  cpSync(from, join(out, to), { recursive: true });
  copied.push(to);
}

// Content Credentials (C2PA) reader.
const c2pa = pkg("@contentauth/c2pa-web");
copy(join(c2pa.dir, "dist", "resources", "c2pa_bg.wasm"), `c2pa-${c2pa.version}.wasm`);

// PDF.js worker, fonts, CMaps and image decoders.
const pdfjs = pkg("pdfjs-dist");
for (const sub of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
  copy(join(pdfjs.dir, sub), `pdfjs-${pdfjs.version}/${sub}`);
}
copy(join(pdfjs.dir, "build", "pdf.worker.min.mjs"), `pdfjs-${pdfjs.version}/pdf.worker.min.mjs`);

// Ghostscript (AGPL-3.0) for PDF compression.
const gs = pkg("@okathira/ghostpdl-wasm");
copy(join(gs.dir, "dist", "gs.wasm"), `gs-${gs.version}/gs.wasm`);
copy(join(gs.dir, "dist", "gs.js"), `gs-${gs.version}/gs.js`);

// Tesseract OCR: worker, LSTM cores and the Spanish and English models.
const tesseract = pkg("tesseract.js");
copy(join(tesseract.dir, "dist", "worker.min.js"), `tesseract-${tesseract.version}/worker.min.js`);
const core = pkg("tesseract.js-core");
for (const file of readdirSync(core.dir).filter((f) => f.endsWith("lstm.wasm.js"))) {
  copy(join(core.dir, file), `tesseract-core-${core.version}/${file}`);
}
for (const lang of ["eng", "spa"]) {
  const data = pkg(`@tesseract.js-data/${lang}`);
  copy(join(data.dir, "4.0.0_best_int", `${lang}.traineddata.gz`), `tessdata-${data.version}/${lang}.traineddata.gz`);
}

// ffmpeg.wasm (GPL-2.0+): single-thread core, and the multi-thread core used where the page is
// cross-origin isolated (COOP/COEP headers on the audio/video routes).
// The @ffmpeg/ffmpeg wrapper (MIT) is served too: its `new Worker(new URL(...))` can't be
// bundled by Turbopack, so it's imported from /vendor at runtime instead.
const ffmpegWrapper = pkg("@ffmpeg/ffmpeg");
for (const file of ["index.js", "classes.js", "const.js", "errors.js", "types.js", "utils.js", "worker.js"]) {
  copy(join(ffmpegWrapper.dir, "dist", "esm", file), `ffmpeg-${ffmpegWrapper.version}/${file}`);
}
const ffmpegCore = pkg("@ffmpeg/core");
for (const file of ["ffmpeg-core.js", "ffmpeg-core.wasm"]) {
  copy(join(ffmpegCore.dir, "dist", "esm", file), `ffmpeg-core-${ffmpegCore.version}/${file}`);
}
const ffmpegCoreMt = pkg("@ffmpeg/core-mt");
for (const file of ["ffmpeg-core.js", "ffmpeg-core.wasm", "ffmpeg-core.worker.js"]) {
  copy(join(ffmpegCoreMt.dir, "dist", "esm", file), `ffmpeg-core-mt-${ffmpegCoreMt.version}/${file}`);
}

// Background removal (AGPL-3.0): only the "small" model and the single-thread ONNX runtimes,
// because that route is not cross-origin isolated. Files are content-addressed chunks
// listed in resources.json, which is rewritten to list only what is copied.
const bg = pkg("@imgly/background-removal-data");
const resources = JSON.parse(readFileSync(join(bg.dir, "dist", "resources.json"), "utf8"));
const wanted = ["/models/small", "/onnxruntime-web/ort-wasm-simd.wasm", "/onnxruntime-web/ort-wasm.wasm"];
const kept = {};
for (const key of wanted) {
  const entry = resources[key];
  if (!entry) throw new Error(`background-removal-data: missing ${key}`);
  kept[key] = entry;
  for (const chunk of entry.chunks) copy(join(bg.dir, "dist", chunk.hash), `background-removal-${bg.version}/${chunk.hash}`);
}
writeFileSync(join(out, `background-removal-${bg.version}`, "resources.json"), JSON.stringify(kept));
copied.push(`background-removal-${bg.version} (${wanted.length} resources)`);

console.log(`vendor: ${copied.join(", ")}`);

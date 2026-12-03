/**
 * Runtime files copied to public/vendor/ by scripts/copy-vendor.mjs, served from Pliego's
 * own domain. Folder names carry the package version; `vendor.test.ts` fails if these
 * drift from the installed packages.
 */
export const VENDOR_VERSIONS = {
  "pdfjs-dist": "6.5.438",
  "@okathira/ghostpdl-wasm": "1.1.0",
  "tesseract.js": "7.0.0",
  "tesseract.js-core": "7.0.0",
  "@tesseract.js-data/eng": "1.0.0",
  "@ffmpeg/ffmpeg": "0.12.15",
  "@ffmpeg/core": "0.12.10",
  "@ffmpeg/core-mt": "0.12.10",
  "@imgly/background-removal-data": "1.4.5",
} as const;

const v = VENDOR_VERSIONS;

export const VENDOR = {
  pdfjs: `/vendor/pdfjs-${v["pdfjs-dist"]}`,
  ghostscript: `/vendor/gs-${v["@okathira/ghostpdl-wasm"]}`,
  tesseractWorker: `/vendor/tesseract-${v["tesseract.js"]}/worker.min.js`,
  tesseractCore: `/vendor/tesseract-core-${v["tesseract.js-core"]}`,
  tessdata: `/vendor/tessdata-${v["@tesseract.js-data/eng"]}`,
  ffmpeg: `/vendor/ffmpeg-${v["@ffmpeg/ffmpeg"]}`,
  ffmpegCore: `/vendor/ffmpeg-core-${v["@ffmpeg/core"]}`,
  ffmpegCoreMt: `/vendor/ffmpeg-core-mt-${v["@ffmpeg/core-mt"]}`,
  backgroundRemoval: `/vendor/background-removal-${v["@imgly/background-removal-data"]}/`,
} as const;

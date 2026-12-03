/// <reference lib="webworker" />
import { expose, transfer } from "comlink";
import type { GhostscriptModuleFactory } from "@okathira/ghostpdl-wasm";
import { VENDOR } from "@/lib/vendor";

/**
 * Ghostscript (AGPL-3.0, WebAssembly) rewrites the PDF with downsampled images.
 * It runs synchronously inside this worker; canceling terminates the worker.
 */
export type CompressionLevel = "light" | "balanced" | "strong";

const SETTINGS: Record<CompressionLevel, string[]> = {
  // 300 dpi images, high JPEG quality.
  light: ["-dPDFSETTINGS=/printer"],
  // 150 dpi.
  balanced: ["-dPDFSETTINGS=/ebook"],
  // 96 dpi and stronger JPEG compression.
  strong: [
    "-dPDFSETTINGS=/screen",
    "-dColorImageResolution=96",
    "-dGrayImageResolution=96",
    "-dMonoImageResolution=200",
  ],
};

const api = {
  async compress(bytes: Uint8Array, level: CompressionLevel, onProgress: (done: number) => void): Promise<Uint8Array> {
    let total = 0;
    const onLine = (line: string) => {
      const range = /Processing pages \d+ through (\d+)/.exec(line);
      if (range) total = Number(range[1]);
      const page = /^Page (\d+)/.exec(line);
      if (page && total > 0) onProgress(Number(page[1]) / (total + 1));
    };
    // Loaded from /vendor at runtime (not bundled): the 15 MB WASM stays out of the build.
    const { default: load } = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${VENDOR.ghostscript}/gs.js`)) as {
      default: GhostscriptModuleFactory;
    };
    const gs = await load({
      locateFile: (file: string) => `${VENDOR.ghostscript}/${file}`,
      print: onLine,
      printErr: () => {},
    });
    gs.FS.writeFile("in.pdf", bytes);
    const code = gs.callMain([
      "-sDEVICE=pdfwrite",
      "-dCompatibilityLevel=1.5",
      ...SETTINGS[level],
      "-dDetectDuplicateImages=true",
      "-dCompressFonts=true",
      "-dNOPAUSE",
      "-dBATCH",
      "-dSAFER",
      "-sOutputFile=out.pdf",
      "in.pdf",
    ]);
    if (code !== 0) throw new Error("decodeFailed");
    const output = gs.FS.readFile("out.pdf");
    onProgress(1);
    return transfer(output, [output.buffer]);
  },
};

export type GhostscriptWorkerApi = typeof api;
expose(api);

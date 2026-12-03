"use client";

import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { PliegoError } from "@/lib/errors";
import { VENDOR } from "@/lib/vendor";

type PdfJs = typeof import("pdfjs-dist");

let library: Promise<PdfJs> | null = null;

/** PDF.js is loaded on first use; its worker, fonts and CMaps come from /vendor. */
export function getPdfJs(): Promise<PdfJs> {
  library ??= import("pdfjs-dist").then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = `${VENDOR.pdfjs}/pdf.worker.min.mjs`;
    return pdfjs;
  });
  return library;
}

/**
 * Opens a PDF for rendering or text extraction. The bytes are copied, because PDF.js
 * transfers its input to its worker.
 */
export async function openPdfJs(data: Uint8Array | Blob, password?: string): Promise<PDFDocumentProxy> {
  const pdfjs = await getPdfJs();
  const bytes = data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data.slice();
  const task = pdfjs.getDocument({
    data: bytes,
    password,
    cMapUrl: `${VENDOR.pdfjs}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${VENDOR.pdfjs}/standard_fonts/`,
    wasmUrl: `${VENDOR.pdfjs}/wasm/`,
    iccUrl: `${VENDOR.pdfjs}/iccs/`,
    enableXfa: false,
  });
  try {
    return await task.promise;
  } catch (error) {
    if (error instanceof pdfjs.PasswordException) {
      throw new PliegoError(password ? "wrongPassword" : "pdfEncrypted");
    }
    throw new PliegoError("decodeFailed");
  }
}

/** Renders a page into a new canvas. `scale` 1 = 72 dpi. */
export async function renderPage(page: PDFPageProxy, scale: number, signal?: AbortSignal): Promise<HTMLCanvasElement> {
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const task = page.render({ canvas, viewport, background: "#ffffff" });
  const abort = () => task.cancel();
  signal?.addEventListener("abort", abort, { once: true });
  try {
    await task.promise;
  } catch {
    throw new PliegoError(signal?.aborted ? "canceled" : "decodeFailed");
  } finally {
    signal?.removeEventListener("abort", abort);
  }
  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new PliegoError("outOfMemory"))), type, quality),
  );
}

/** Largest scale that keeps the canvas under ~16 megapixels (safe on phones). */
export function safeScale(page: PDFPageProxy, wanted: number, maxPixels = 16_000_000): number {
  const { width, height } = page.getViewport({ scale: 1 });
  return Math.min(wanted, Math.sqrt(maxPixels / (width * height)));
}

/**
 * Extracts the text of every page, keeping line breaks where PDF.js reports them.
 * Pages are separated by a blank line.
 */
export async function extractText(
  doc: PDFDocumentProxy,
  onProgress?: (done: number) => void,
  signal?: AbortSignal,
): Promise<string[]> {
  const pages: string[] = [];
  for (let number = 1; number <= doc.numPages; number++) {
    if (signal?.aborted) throw new PliegoError("canceled");
    const page = await doc.getPage(number);
    const content = await page.getTextContent();
    let text = "";
    for (const item of content.items) {
      if (!("str" in item)) continue;
      text += item.str;
      if (item.hasEOL) text += "\n";
    }
    pages.push(text.replace(/[ \t]+\n/g, "\n").trim());
    page.cleanup();
    onProgress?.(number / doc.numPages);
  }
  return pages;
}

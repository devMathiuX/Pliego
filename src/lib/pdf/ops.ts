import {
  EncryptedPDFError,
  PDFDict,
  PDFDocument,
  PDFInvalidObject,
  PDFName,
  StandardFonts,
  degrees,
  rgb,
  type PDFFont,
} from "@cantoo/pdf-lib";
import { PliegoError } from "@/lib/errors";
import { normalizeRotation } from "./pages";

/**
 * PDF operations on raw bytes (pdf-lib). Pure functions, run inside the PDF worker
 * and in unit tests.
 */

function isWrongPassword(error: unknown): boolean {
  return error instanceof Error && /password/i.test(error.message);
}

/** Removes what decryption leaves behind, so the saved file is a plain PDF. */
function dropEncryptionLeftovers(doc: PDFDocument): void {
  for (const [ref, object] of doc.context.enumerateIndirectObjects()) {
    if (object instanceof PDFInvalidObject) doc.context.delete(ref);
    else if (
      object instanceof PDFDict &&
      object.get(PDFName.of("Filter")) === PDFName.of("Standard") &&
      object.has(PDFName.of("O")) &&
      object.has(PDFName.of("U"))
    ) {
      doc.context.delete(ref);
    }
  }
}

/**
 * Opens a PDF. Files that only restrict editing (owner password, empty user password)
 * open without asking; files that need a password to open throw `pdfEncrypted`
 * (or `wrongPassword` when one was given).
 */
export async function openPdf(bytes: Uint8Array, password?: string): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (error) {
    if (!(error instanceof EncryptedPDFError)) throw new PliegoError("decodeFailed");
  }
  try {
    const doc = await PDFDocument.load(bytes, { password: password ?? "", updateMetadata: false });
    dropEncryptionLeftovers(doc);
    return doc;
  } catch (error) {
    if (isWrongPassword(error)) throw new PliegoError(password ? "wrongPassword" : "pdfEncrypted");
    throw new PliegoError("decodeFailed");
  }
}

/** True if the PDF needs a password to open. */
export async function needsPassword(bytes: Uint8Array): Promise<boolean> {
  try {
    await openPdf(bytes);
    return false;
  } catch (error) {
    if (error instanceof PliegoError && error.code === "pdfEncrypted") return true;
    throw error;
  }
}

export async function getPageCount(bytes: Uint8Array): Promise<number> {
  return (await openPdf(bytes)).getPageCount();
}

function save(doc: PDFDocument): Promise<Uint8Array> {
  return doc.save({ useObjectStreams: true });
}

/** New document with the source's title, author and subject. */
async function derived(source: PDFDocument): Promise<PDFDocument> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const title = source.getTitle();
  const author = source.getAuthor();
  const subject = source.getSubject();
  if (title) doc.setTitle(title);
  if (author) doc.setAuthor(author);
  if (subject) doc.setSubject(subject);
  doc.setProducer("Pliego");
  return doc;
}

export async function mergePdfs(files: Uint8Array[], onProgress?: (done: number) => void): Promise<Uint8Array> {
  if (files.length === 0) throw new PliegoError("unknown");
  let target: PDFDocument | null = null;
  for (const [index, bytes] of files.entries()) {
    const source = await openPdf(bytes);
    target ??= await derived(source);
    const pages = await target.copyPages(source, source.getPageIndices());
    for (const page of pages) target.addPage(page);
    onProgress?.((index + 1) / files.length);
  }
  return save(target as PDFDocument);
}

/** One PDF per list of 0-based page indexes. */
export async function splitPdf(bytes: Uint8Array, groups: number[][], onProgress?: (done: number) => void): Promise<Uint8Array[]> {
  const source = await openPdf(bytes);
  const outputs: Uint8Array[] = [];
  for (const [index, group] of groups.entries()) {
    const doc = await derived(source);
    for (const page of await doc.copyPages(source, group)) doc.addPage(page);
    outputs.push(await save(doc));
    onProgress?.((index + 1) / groups.length);
  }
  return outputs;
}

export interface PageEdit {
  /** 0-based page index in the source. */
  index: number;
  /** Extra clockwise rotation in degrees (multiple of 90). */
  rotate: number;
}

/** Rebuilds the document with pages in the given order and rotation; pages left out are deleted. */
export async function organizePdf(bytes: Uint8Array, edits: PageEdit[]): Promise<Uint8Array> {
  if (edits.length === 0) throw new PliegoError("unknown");
  const source = await openPdf(bytes);
  const doc = await derived(source);
  const pages = await doc.copyPages(
    source,
    edits.map((edit) => edit.index),
  );
  pages.forEach((page, position) => {
    const extra = edits[position]?.rotate ?? 0;
    if (extra) page.setRotation(degrees(normalizeRotation(page.getRotation().angle + extra)));
    doc.addPage(page);
  });
  return save(doc);
}

export async function protectPdf(bytes: Uint8Array, userPassword: string): Promise<Uint8Array> {
  if (!userPassword) throw new PliegoError("unknown");
  const doc = await openPdf(bytes);
  doc.encrypt({
    userPassword,
    ownerPassword: userPassword,
    permissions: {
      printing: "highResolution",
      modifying: true,
      copying: true,
      annotating: true,
      fillingForms: true,
      contentAccessibility: true,
      documentAssembly: true,
    },
  });
  return save(doc);
}

export async function unlockPdf(bytes: Uint8Array, password: string): Promise<Uint8Array> {
  const doc = await openPdf(bytes, password);
  return save(doc);
}

export interface PdfWatermark {
  text: string;
  /** Font size as a fraction of the page's shorter side. */
  size: number;
  /** 0–1. */
  opacity: number;
  /** "#rrggbb". */
  color: string;
  /** Counter-clockwise degrees. */
  rotation: number;
  /** One mark in the center, or repeated across the page. */
  tile: boolean;
}

function hexToRgb(hex: string) {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return rgb(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255);
}

/** Keeps only characters the standard font can draw (Latin-1 covers Spanish and English). */
export function drawableText(font: PDFFont, text: string): string {
  const supported = new Set(font.getCharacterSet());
  return Array.from(text)
    .filter((char) => char === " " || supported.has(char.codePointAt(0) ?? -1))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

export async function watermarkPdf(bytes: Uint8Array, mark: PdfWatermark): Promise<Uint8Array> {
  const doc = await openPdf(bytes);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const text = drawableText(font, mark.text);
  if (!text) throw new PliegoError("encodeFailed");
  const color = hexToRgb(mark.color);
  const angle = (mark.rotation * Math.PI) / 180;

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const size = Math.max(6, Math.min(width, height) * mark.size);
    const textWidth = font.widthOfTextAtSize(text, size);
    const textHeight = font.heightAtSize(size, { descender: false });
    // Offset so the text's center (not its baseline start) sits on the anchor.
    const dx = (textWidth / 2) * Math.cos(angle) - (textHeight / 2) * Math.sin(angle);
    const dy = (textWidth / 2) * Math.sin(angle) + (textHeight / 2) * Math.cos(angle);
    const draw = (cx: number, cy: number) =>
      page.drawText(text, { x: cx - dx, y: cy - dy, size, font, color, opacity: mark.opacity, rotate: degrees(mark.rotation) });

    if (!mark.tile) {
      draw(width / 2, height / 2);
      continue;
    }
    const stepX = textWidth * 1.4 + size * 2;
    const stepY = size * 5;
    const diagonal = Math.hypot(width, height);
    for (let y = -diagonal / 2, row = 0; y < height + diagonal / 2; y += stepY, row++) {
      for (let x = -diagonal / 2 + (row % 2) * (stepX / 2); x < width + diagonal / 2; x += stepX) {
        const cx = x;
        const cy = y;
        // Skip anchors whose text could not reach the page.
        if (cx < -textWidth || cx > width + textWidth || cy < -textWidth || cy > height + textWidth) continue;
        draw(cx, cy);
      }
    }
  }
  return save(doc);
}

export type PageSize = "a4" | "letter" | "fit";
export type Orientation = "auto" | "portrait" | "landscape";

export interface ImagesToPdfOptions {
  pageSize: PageSize;
  orientation: Orientation;
  /** Margin in points (1/72 inch). */
  margin: number;
}

export interface PdfImage {
  bytes: Uint8Array;
  kind: "jpeg" | "png";
}

const PAGE_SIZES: Record<Exclude<PageSize, "fit">, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

/** One image per page, scaled to fit inside the margins and centered. */
export async function imagesToPdf(images: PdfImage[], options: ImagesToPdfOptions, onProgress?: (done: number) => void): Promise<Uint8Array> {
  if (images.length === 0) throw new PliegoError("unknown");
  const doc = await PDFDocument.create();
  doc.setProducer("Pliego");
  for (const [index, image] of images.entries()) {
    let embedded;
    try {
      embedded = image.kind === "jpeg" ? await doc.embedJpg(image.bytes) : await doc.embedPng(image.bytes);
    } catch {
      throw new PliegoError("decodeFailed");
    }
    const { width: iw, height: ih } = embedded;
    const margin = options.margin;
    let pageWidth: number;
    let pageHeight: number;
    if (options.pageSize === "fit") {
      pageWidth = iw + margin * 2;
      pageHeight = ih + margin * 2;
    } else {
      const [shortSide, longSide] = PAGE_SIZES[options.pageSize];
      const landscape = options.orientation === "landscape" || (options.orientation === "auto" && iw > ih);
      [pageWidth, pageHeight] = landscape ? [longSide, shortSide] : [shortSide, longSide];
    }
    const page = doc.addPage([pageWidth, pageHeight]);
    const scale = Math.min((pageWidth - margin * 2) / iw, (pageHeight - margin * 2) / ih, options.pageSize === "fit" ? 1 : Infinity);
    const w = iw * scale;
    const h = ih * scale;
    page.drawImage(embedded, { x: (pageWidth - w) / 2, y: (pageHeight - h) / 2, width: w, height: h });
    onProgress?.((index + 1) / images.length);
  }
  return save(doc);
}

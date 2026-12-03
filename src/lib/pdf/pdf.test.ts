import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { imagesToPdf, mergePdfs, openPdf, organizePdf, protectPdf, splitPdf, unlockPdf, watermarkPdf } from "./ops";
import { formatPageList, normalizeRotation, parsePageRanges } from "./pages";

const fixture = (name: string) => new Uint8Array(readFileSync(join(process.cwd(), "e2e", "fixtures", name)));
const doc = fixture("doc.pdf");
const pages = async (bytes: Uint8Array) => (await PDFDocument.load(bytes)).getPageCount();

describe("page ranges", () => {
  it("parses ranges, open ends and single pages", () => {
    expect(parsePageRanges("1-3, 5", 6)).toEqual([[0, 1, 2], [4]]);
    expect(parsePageRanges("5-", 6)).toEqual([[4, 5]]);
    expect(parsePageRanges("-2", 6)).toEqual([[0, 1]]);
    expect(parsePageRanges("2", 6)).toEqual([[1]]);
  });

  it("rejects invalid and out-of-range input", () => {
    expect(parsePageRanges("", 6)).toBeNull();
    expect(parsePageRanges("0", 6)).toBeNull();
    expect(parsePageRanges("4-2", 6)).toBeNull();
    expect(parsePageRanges("7", 6)).toBeNull();
    expect(parsePageRanges("a", 6)).toBeNull();
  });

  it("formats page lists", () => {
    expect(formatPageList([0, 1, 2, 4, 6, 7])).toBe("1-3, 5, 7-8");
    expect(formatPageList([])).toBe("");
  });

  it("normalizes rotations", () => {
    expect(normalizeRotation(-90)).toBe(270);
    expect(normalizeRotation(450)).toBe(90);
  });
});

describe("pdf operations", () => {
  it("merges", async () => {
    expect(await pages(await mergePdfs([doc, doc]))).toBe(6);
  });

  it("splits by groups", async () => {
    const parts = await splitPdf(doc, [[0], [1, 2]]);
    expect(await Promise.all(parts.map(pages))).toEqual([1, 2]);
  });

  it("reorders, rotates and deletes pages", async () => {
    const out = await PDFDocument.load(await organizePdf(doc, [{ index: 2, rotate: 90 }, { index: 0, rotate: -90 }]));
    expect(out.getPageCount()).toBe(2);
    expect(out.getPage(0).getRotation().angle).toBe(90);
    expect(out.getPage(1).getRotation().angle).toBe(270);
    expect(out.getPage(1).getSize().width).toBe(595);
    expect(out.getTitle()).toBe("Documento de prueba");
  });

  it("adds and removes a password (AES-256)", async () => {
    const locked = await protectPdf(doc, "secreto");
    await expect(openPdf(locked)).rejects.toThrow("pdfEncrypted");
    await expect(openPdf(locked, "mal")).rejects.toThrow("wrongPassword");
    const unlocked = await unlockPdf(locked, "secreto");
    const reopened = await PDFDocument.load(unlocked);
    expect(reopened.isEncrypted).toBe(false);
    expect(reopened.getPageCount()).toBe(3);
  });

  it("unlocks files encrypted by other tools (AES-128)", async () => {
    const unlocked = await unlockPdf(fixture("locked.pdf"), "abc");
    expect((await PDFDocument.load(unlocked)).isEncrypted).toBe(false);
  });

  it("opens files that only restrict editing without asking for a password", async () => {
    expect((await openPdf(fixture("owner-only.pdf"))).getPageCount()).toBe(3);
  });

  it("adds a watermark and drops characters the font cannot draw", async () => {
    const out = await watermarkPdf(doc, { text: "CONFIDENCIAL ñ ✓", size: 0.08, opacity: 0.3, color: "#ff0000", rotation: 45, tile: true });
    expect(out.length).toBeGreaterThan(doc.length);
    await expect(watermarkPdf(doc, { text: "✓", size: 0.1, opacity: 1, color: "#000000", rotation: 0, tile: false })).rejects.toThrow(
      "encodeFailed",
    );
  });

  it("rejects files that are not PDFs", async () => {
    await expect(openPdf(new TextEncoder().encode("hello"))).rejects.toThrow("decodeFailed");
  });

  it("builds a PDF from images", async () => {
    const jpeg = fixture("photo.jpg");
    const png = fixture("graphic.png");
    const out = await PDFDocument.load(await imagesToPdf([{ bytes: jpeg, kind: "jpeg" }, { bytes: png, kind: "png" }], { pageSize: "a4", orientation: "auto", margin: 20 }));
    expect(out.getPageCount()).toBe(2);
    const fit = await PDFDocument.load(await imagesToPdf([{ bytes: png, kind: "png" }], { pageSize: "fit", orientation: "auto", margin: 0 }));
    expect(fit.getPage(0).getWidth()).toBeGreaterThan(0);
  });
});

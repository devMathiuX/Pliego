import { describe, expect, it } from "vitest";
import { resolveOutputFormat, sniffImageFormat } from "./formats";

const bytes = (...values: (number | string)[]) =>
  new Uint8Array(
    values.flatMap((v) => (typeof v === "string" ? [...v].map((c) => c.charCodeAt(0)) : [v])).concat(Array(16).fill(0)),
  );

describe("sniffImageFormat", () => {
  it("recognizes formats by their magic bytes", () => {
    expect(sniffImageFormat(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("jpeg");
    expect(sniffImageFormat(bytes(0x89, "PNG\r\n"))).toBe("png");
    expect(sniffImageFormat(bytes("RIFF", 0, 0, 0, 0, "WEBPVP8 "))).toBe("webp");
    expect(sniffImageFormat(bytes(0, 0, 0, 0x1c, "ftypavif"))).toBe("avif");
    expect(sniffImageFormat(bytes(0, 0, 0, 0x18, "ftypheic", 0, 0, 0, 0, "mif1heic"))).toBe("heic");
    expect(sniffImageFormat(bytes(0, 0, 0, 0x18, "ftypmif1", 0, 0, 0, 0, "mif1avif"))).toBe("avif");
    expect(sniffImageFormat(bytes("GIF89a"))).toBe("gif");
    expect(sniffImageFormat(bytes("BM"))).toBe("bmp");
    expect(sniffImageFormat(bytes('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg">'))).toBe("svg");
  });
  it("returns null for anything else", () => {
    expect(sniffImageFormat(bytes("%PDF-1.7"))).toBeNull();
    expect(sniffImageFormat(bytes(0, 0, 0, 0x18, "ftypisom"))).toBeNull();
    expect(sniffImageFormat(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });
});

describe("resolveOutputFormat", () => {
  it("keeps writable input formats", () => {
    expect(resolveOutputFormat("original", "jpeg")).toBe("jpeg");
    expect(resolveOutputFormat("original", "avif")).toBe("avif");
  });
  it("falls back for formats we can't write", () => {
    expect(resolveOutputFormat("original", "heic")).toBe("jpeg");
    expect(resolveOutputFormat("original", "gif")).toBe("png");
    expect(resolveOutputFormat("original", "svg")).toBe("png");
    expect(resolveOutputFormat("original", "bmp")).toBe("webp");
  });
  it("respects an explicit choice", () => {
    expect(resolveOutputFormat("ico", "png")).toBe("ico");
  });
});

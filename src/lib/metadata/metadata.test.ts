import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isAiSourceType, matchGenerator, originHints } from "./ai-origin";
import { toExifDate } from "./edit";
import { readPngText, writePngText } from "./png-text";
import { readJpegOrientation, stripJpeg, stripPng, stripWebp } from "./strip";
import { findXmp, xmpValue } from "./xmp";

const fixture = (name: string) => new Uint8Array(readFileSync(join(__dirname, "../../../e2e/fixtures", name)));
const latin1 = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

describe("stripJpeg", () => {
  const original = fixture("gps.jpg");

  it("removes EXIF, GPS, XMP and comments", () => {
    const clean = stripJpeg(original);
    const text = latin1(clean);
    expect(text).not.toContain("PliegoCam");
    expect(text).not.toContain("x:xmpmeta");
    expect(text).not.toContain("secret comment");
    expect(clean.length).toBeLessThan(original.length);
  });

  it("keeps the orientation so photos are not rotated", () => {
    expect(readJpegOrientation(original)).toBe(6);
    expect(readJpegOrientation(stripJpeg(original))).toBe(6);
  });

  it("keeps the compressed image data byte for byte", () => {
    const clean = stripJpeg(original);
    const sos = (bytes: Uint8Array) => {
      for (let i = 0; i < bytes.length - 1; i++) if (bytes[i] === 0xff && bytes[i + 1] === 0xda) return bytes.subarray(i);
      return new Uint8Array();
    };
    expect(sos(clean)).toEqual(sos(original));
  });
});

describe("stripPng / PNG text", () => {
  const original = fixture("text.png");

  it("reads tEXt and UTF-8 iTXt", () => {
    expect(readPngText(original)).toMatchObject({ Author: "Ana", Title: "Atardecer ñ" });
  });

  it("removes text chunks", () => {
    expect(readPngText(stripPng(original))).toEqual({});
  });

  it("writes and replaces fields", () => {
    const edited = writePngText(original, { Author: "Bea", Copyright: "© 2026", Title: "" });
    expect(readPngText(edited)).toEqual({ Author: "Bea", Copyright: "© 2026" });
  });
});

describe("stripWebp", () => {
  it("removes the EXIF chunk and keeps a valid RIFF size", () => {
    const original = fixture("plain.webp");
    expect(latin1(original)).toContain("PliegoCam");
    const clean = stripWebp(original);
    expect(latin1(clean)).not.toContain("PliegoCam");
    expect(new DataView(clean.buffer).getUint32(4, true)).toBe(clean.length - 8);
  });
});

describe("XMP and AI origin", () => {
  const xmp = findXmp(fixture("gps.jpg"));

  it("finds the XMP packet and reads properties", () => {
    expect(xmp).not.toBeNull();
    expect(xmpValue(xmp!, "Iptc4xmpExt:DigitalSourceType")).toContain("trainedAlgorithmicMedia");
  });

  it("flags IPTC AI source types and known generators", () => {
    expect(isAiSourceType("http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia")).toBe(true);
    expect(isAiSourceType("digitalCapture")).toBe(false);
    expect(matchGenerator("Adobe Firefly 3")).toBe("Adobe Firefly");
    expect(matchGenerator("Adobe Photoshop 25.0")).toBeNull();
    expect(matchGenerator("Affinity Designer")).toBeNull();
    const hints = originHints(xmp, { Software: "Midjourney v6" });
    expect(hints.declaresAi).toBe(true);
    expect(hints.generatorFields).toEqual([{ field: "Software", value: "Midjourney v6", generator: "Midjourney" }]);
  });
});

describe("toExifDate", () => {
  it("converts datetime-local values", () => {
    expect(toExifDate("2026-12-03T08:05")).toBe("2026:12:03 08:05:00");
    expect(toExifDate("")).toBeNull();
  });
});

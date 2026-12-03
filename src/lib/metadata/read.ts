import { sniffImageFormat, INPUT_LABELS, type InputFormat } from "@/lib/image/formats";
import { readPngText } from "./png-text";
import { findXmp, xmpValue } from "./xmp";

/** Groups shown in the metadata table, in display order. */
export const FIELD_GROUPS = ["description", "author", "date", "camera", "capture", "software", "location"] as const;
export type FieldGroup = (typeof FIELD_GROUPS)[number];

/** Curated fields with a translated label (`metadata.fields.<key>`). */
const CURATED: Record<string, FieldGroup> = {
  ImageDescription: "description",
  XPTitle: "description",
  Title: "description",
  Description: "description",
  XPComment: "description",
  Artist: "author",
  XPAuthor: "author",
  Author: "author",
  Copyright: "author",
  DateTimeOriginal: "date",
  CreateDate: "date",
  ModifyDate: "date",
  "Creation Time": "date",
  Make: "camera",
  Model: "camera",
  LensModel: "camera",
  ExposureTime: "capture",
  FNumber: "capture",
  ISO: "capture",
  FocalLength: "capture",
  Flash: "capture",
  Software: "software",
  CreatorTool: "software",
  HostComputer: "software",
  GPSAltitude: "location",
};

export interface MetadataField {
  key: string;
  value: string;
  group: FieldGroup | "other";
}

export interface MetadataReport {
  format: InputFormat | null;
  formatLabel: string;
  fields: MetadataField[];
  gps: { latitude: number; longitude: number } | null;
  xmp: string | null;
  /** True when anything personal or identifying was found. */
  hasMetadata: boolean;
}

const SKIP = new Set([
  "thumbnail",
  "ThumbnailOffset",
  "ThumbnailLength",
  "MakerNote",
  "PrintIM",
  "ComponentsConfiguration",
  "ExifVersion",
  "FlashpixVersion",
  "InteropIndex",
  "InteropVersion",
  "GPSLatitude",
  "GPSLongitude",
  "GPSLatitudeRef",
  "GPSLongitudeRef",
  "latitude",
  "longitude",
  "GPSVersionID",
]);

function formatValue(key: string, value: unknown, locale: string): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Uint8Array || value instanceof ArrayBuffer) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? null
      : new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(value);
  }
  if (typeof value === "number") {
    if (key === "ExposureTime" && value > 0 && value < 1) return `1/${Math.round(1 / value)} s`;
    if (key === "ExposureTime") return `${value} s`;
    if (key === "FNumber") return `f/${value}`;
    if (key === "FocalLength") return `${value} mm`;
    if (key === "GPSAltitude") return `${Math.round(value)} m`;
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(value);
  }
  if (Array.isArray(value)) {
    const parts = value.map((item) => formatValue(key, item, locale)).filter(Boolean);
    return parts.length ? parts.join(", ") : null;
  }
  if (typeof value === "object") {
    // XMP language alternatives come as { lang, value } or { value }.
    const inner = (value as { value?: unknown }).value;
    return inner !== undefined ? formatValue(key, inner, locale) : null;
  }
  const text = String(value).replace(/\0+$/, "").trim();
  return text || null;
}

/** Extracts the TIFF/EXIF payload from a WebP "EXIF" chunk, which exifr can't find on its own. */
function webpExif(bytes: Uint8Array): Uint8Array | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const type = String.fromCharCode(...bytes.subarray(offset, offset + 4));
    const size = view.getUint32(offset + 4, true);
    if (type === "EXIF") {
      let data = bytes.subarray(offset + 8, offset + 8 + size);
      if (String.fromCharCode(...data.subarray(0, 4)) === "Exif") data = data.subarray(6);
      return data;
    }
    offset += 8 + size + (size % 2);
  }
  return null;
}

/** Reads every readable metadata field of an image, in the browser. */
export async function readImageMetadata(file: Blob, locale: string): Promise<MetadataReport> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = sniffImageFormat(bytes);
  const { default: exifr } = await import("exifr");

  const raw: Record<string, unknown> = {};
  let gps: MetadataReport["gps"] = null;
  const source = format === "webp" ? webpExif(bytes) : bytes;
  if (source && format !== "svg") {
    try {
      const parsed = await exifr.parse(source, {
        tiff: true,
        exif: true,
        gps: true,
        xmp: true,
        iptc: true,
        icc: false,
        jfif: false,
        ihdr: false,
        makerNote: false,
        userComment: true,
        mergeOutput: true,
        translateValues: true,
        reviveValues: true,
      });
      if (parsed) Object.assign(raw, parsed);
      if (typeof parsed?.latitude === "number" && typeof parsed?.longitude === "number") {
        gps = { latitude: parsed.latitude, longitude: parsed.longitude };
      }
    } catch {
      // No readable EXIF: carry on with the other sources.
    }
  }
  if (format === "png") Object.assign(raw, readPngText(bytes));

  const xmp = findXmp(bytes);
  if (xmp) {
    for (const [key, name] of [
      ["CreatorTool", "xmp:CreatorTool"],
      ["Title", "dc:title"],
      ["Description", "dc:description"],
      ["Author", "dc:creator"],
      ["Copyright", "dc:rights"],
      ["DigitalSourceType", "Iptc4xmpExt:DigitalSourceType"],
    ] as const) {
      if (raw[key] === undefined) {
        const value = xmpValue(xmp, name);
        if (value) raw[key] = value;
      }
    }
  }

  const fields: MetadataField[] = [];
  for (const [key, value] of Object.entries(raw)) {
    if (SKIP.has(key) || key.startsWith("xmlns") || key.startsWith("Xmp")) continue;
    const formatted = formatValue(key, value, locale);
    if (!formatted || formatted.length > 2000) continue;
    fields.push({ key, value: formatted, group: CURATED[key] ?? "other" });
  }

  return {
    format,
    formatLabel: format ? INPUT_LABELS[format] : "—",
    fields,
    gps,
    xmp,
    hasMetadata: fields.length > 0 || gps !== null || xmp !== null,
  };
}

/** "34.6037° S, 58.3816° W" with localized cardinal letters. */
export function formatCoordinates(
  gps: { latitude: number; longitude: number },
  locale: string,
  letters: { n: string; s: string; e: string; w: string },
): string {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 5 });
  const lat = `${number.format(Math.abs(gps.latitude))}° ${gps.latitude >= 0 ? letters.n : letters.s}`;
  const lon = `${number.format(Math.abs(gps.longitude))}° ${gps.longitude >= 0 ? letters.e : letters.w}`;
  return `${lat}, ${lon}`;
}

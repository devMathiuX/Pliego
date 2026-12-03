import { sniffImageFormat } from "@/lib/image/formats";
import { readPngText, writePngText } from "./png-text";

/** Fields people can edit. Empty strings remove the field. */
export interface EditableFields {
  title: string;
  description: string;
  author: string;
  copyright: string;
  /** "YYYY-MM-DDTHH:mm" (from <input type="datetime-local">), or "". */
  date: string;
}

export const EMPTY_FIELDS: EditableFields = { title: "", description: "", author: "", copyright: "", date: "" };

export const EDITABLE_FORMATS = ["jpeg", "png"] as const;

const toBinary = (bytes: Uint8Array) => {
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return out;
};
const fromBinary = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));
/** EXIF ASCII fields: write UTF-8 bytes, which modern readers decode correctly. */
const utf8Binary = (text: string) => toBinary(new TextEncoder().encode(text));
/** Windows XP* tags: UCS-2 little endian, null-terminated, as a byte array. */
const ucs2 = (text: string) => {
  const out: number[] = [];
  for (const char of text) {
    const code = char.charCodeAt(0);
    out.push(code & 0xff, code >> 8);
  }
  return [...out, 0, 0];
};

/** "2024-05-01T13:45" → "2024:05:01 13:45:00" (EXIF date format). */
export function toExifDate(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  return match ? `${match[1]}:${match[2]}:${match[3]} ${match[4]}:${match[5]}:00` : null;
}

async function editJpeg(bytes: Uint8Array, fields: EditableFields): Promise<Uint8Array> {
  const piexif = (await import("piexifjs")).default;
  const binary = toBinary(bytes);
  let exif: ReturnType<typeof piexif.load>;
  try {
    exif = piexif.load(binary);
  } catch {
    exif = { "0th": {}, Exif: {}, GPS: {}, Interop: {}, "1st": {}, thumbnail: null } as unknown as ReturnType<
      typeof piexif.load
    >;
  }
  const zeroth = (exif["0th"] ??= {}) as Record<number, unknown>;
  const exifIfd = (exif.Exif ??= {}) as Record<number, unknown>;
  const set = (ifd: Record<number, unknown>, tag: number, value: unknown, present: boolean) => {
    if (present) ifd[tag] = value;
    else delete ifd[tag];
  };
  const { ImageIFD, ExifIFD } = piexif;
  set(zeroth, ImageIFD.ImageDescription, utf8Binary(fields.description), !!fields.description);
  set(zeroth, ImageIFD.Artist, utf8Binary(fields.author), !!fields.author);
  set(zeroth, ImageIFD.Copyright, utf8Binary(fields.copyright), !!fields.copyright);
  set(zeroth, ImageIFD.XPTitle, ucs2(fields.title), !!fields.title);
  set(zeroth, ImageIFD.XPAuthor, ucs2(fields.author), !!fields.author);
  set(zeroth, ImageIFD.XPComment, ucs2(fields.description), !!fields.description);
  const date = toExifDate(fields.date);
  set(zeroth, ImageIFD.DateTime, date, !!date);
  set(exifIfd, ExifIFD.DateTimeOriginal, date, !!date);
  set(exifIfd, ExifIFD.DateTimeDigitized, date, !!date);
  // Maker notes often break re-serialization and are irrelevant here.
  delete exifIfd[ExifIFD.MakerNote];

  const dumped = piexif.dump(exif);
  return fromBinary(piexif.insert(dumped, binary));
}

function editPng(bytes: Uint8Array, fields: EditableFields): Uint8Array {
  const date = fields.date ? new Date(fields.date) : null;
  return writePngText(bytes, {
    Title: fields.title,
    Description: fields.description,
    Author: fields.author,
    Copyright: fields.copyright,
    "Creation Time": date && !Number.isNaN(date.getTime()) ? date.toUTCString() : "",
  });
}

/** Writes the edited fields. Supports JPEG (EXIF) and PNG (text chunks). */
export async function writeImageFields(bytes: Uint8Array, fields: EditableFields): Promise<Uint8Array> {
  const format = sniffImageFormat(bytes);
  if (format === "jpeg") return editJpeg(bytes, fields);
  if (format === "png") return editPng(bytes, fields);
  throw new Error("unsupportedType");
}

/** Current values, to prefill the form. */
export async function readEditableFields(bytes: Uint8Array): Promise<EditableFields> {
  const format = sniffImageFormat(bytes);
  if (format === "png") {
    const text = readPngText(bytes);
    const created = text["Creation Time"] ? new Date(text["Creation Time"]) : null;
    return {
      title: text.Title ?? "",
      description: text.Description ?? "",
      author: text.Author ?? "",
      copyright: text.Copyright ?? "",
      date: created && !Number.isNaN(created.getTime()) ? toLocalInput(created) : "",
    };
  }
  if (format !== "jpeg") return { ...EMPTY_FIELDS };
  const { default: exifr } = await import("exifr");
  try {
    const data = (await exifr.parse(bytes, { tiff: true, exif: true, xmp: false, iptc: false, reviveValues: true })) ?? {};
    const text = (value: unknown) => (typeof value === "string" ? value.replace(/\0+$/, "").trim() : "");
    const date = data.DateTimeOriginal instanceof Date ? data.DateTimeOriginal : null;
    return {
      title: text(data.XPTitle),
      description: text(data.ImageDescription) || text(data.XPComment),
      author: text(data.Artist) || text(data.XPAuthor),
      copyright: text(data.Copyright),
      date: date && !Number.isNaN(date.getTime()) ? toLocalInput(date) : "",
    };
  } catch {
    return { ...EMPTY_FIELDS };
  }
}

function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

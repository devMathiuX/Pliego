/**
 * Lossless metadata removal: the image data is copied byte for byte, only metadata
 * blocks are dropped. Pure functions over Uint8Array (unit-tested).
 *
 * Kept on purpose: color profiles (ICC), because removing them changes how colors look,
 * and the JPEG orientation, because without it phone photos would appear rotated.
 */

const JPEG_SOI = 0xd8;
const JPEG_SOS = 0xda;
const JPEG_EOI = 0xd9;
const APP1 = 0xe1;
const APP2 = 0xe2;
const APP14 = 0xee;
const COM = 0xfe;

const startsWith = (bytes: Uint8Array, offset: number, text: string) =>
  [...text].every((char, i) => bytes[offset + i] === char.charCodeAt(0));

/** Reads the EXIF orientation (1–8) from a JPEG, or 1 if absent. */
export function readJpegOrientation(bytes: Uint8Array): number {
  let offset = 2;
  while (offset + 4 < bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1] ?? 0;
    const length = ((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0);
    if (marker === JPEG_SOS) break;
    if (marker === APP1 && startsWith(bytes, offset + 4, "Exif\0\0")) {
      const tiff = offset + 10;
      const little = bytes[tiff] === 0x49;
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const u16 = (at: number) => view.getUint16(at, little);
      const u32 = (at: number) => view.getUint32(at, little);
      const ifd = tiff + u32(tiff + 4);
      const entries = u16(ifd);
      for (let i = 0; i < entries; i++) {
        const entry = ifd + 2 + i * 12;
        if (u16(entry) === 0x0112) return u16(entry + 8);
      }
      return 1;
    }
    offset += 2 + length;
  }
  return 1;
}

/** Minimal APP1 EXIF segment that only carries the orientation tag. */
export function orientationSegment(orientation: number): Uint8Array {
  // "Exif\0\0" + TIFF header (big endian) + IFD0 with one entry + next-IFD pointer.
  const tiff = [
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // MM, 42, IFD0 at 8
    0x00, 0x01, // one entry
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation & 0xff, 0x00, 0x00, // Orientation, SHORT, 1
    0x00, 0x00, 0x00, 0x00, // no next IFD
  ];
  const payload = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff];
  const length = payload.length + 2;
  return new Uint8Array([0xff, APP1, length >> 8, length & 0xff, ...payload]);
}

/** Removes EXIF, XMP, IPTC/Photoshop and comments from a JPEG. */
export function stripJpeg(bytes: Uint8Array): Uint8Array {
  if (bytes[0] !== 0xff || bytes[1] !== JPEG_SOI) throw new Error("unsupportedType");
  const orientation = readJpegOrientation(bytes);
  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  if (orientation !== 1) parts.push(orientationSegment(orientation));

  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) throw new Error("decodeFailed");
    const marker = bytes[offset + 1] ?? 0;
    if (marker === 0xff) {
      offset += 1; // fill byte
      continue;
    }
    if (marker === JPEG_SOS || marker === JPEG_EOI) {
      parts.push(bytes.subarray(offset)); // compressed image data until the end
      break;
    }
    const length = ((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0);
    const segment = bytes.subarray(offset, offset + 2 + length);
    const isApp = marker >= 0xe0 && marker <= 0xef;
    const keepApp =
      marker === 0xe0 || // JFIF
      marker === APP14 || // Adobe color transform
      (marker === APP2 && startsWith(bytes, offset + 4, "ICC_PROFILE")); // color profile
    if ((!isApp || keepApp) && marker !== COM) parts.push(segment);
    offset += 2 + length;
  }
  return concat(parts);
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** Text, EXIF and timestamp chunks. */
const PNG_METADATA_CHUNKS = new Set(["tEXt", "zTXt", "iTXt", "eXIf", "tIME"]);

/** Iterates PNG chunks as { type, start, end } byte ranges (end exclusive, includes CRC). */
export function* pngChunks(bytes: Uint8Array): Generator<{ type: string; start: number; end: number; dataStart: number; length: number }> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const end = offset + 12 + length;
    yield { type, start: offset, end, dataStart: offset + 8, length };
    if (type === "IEND") break;
    offset = end;
  }
}

export function isPng(bytes: Uint8Array): boolean {
  return PNG_SIGNATURE.every((value, i) => bytes[i] === value);
}

/** Removes text, EXIF and time chunks from a PNG. */
export function stripPng(bytes: Uint8Array): Uint8Array {
  if (!isPng(bytes)) throw new Error("unsupportedType");
  const parts: Uint8Array[] = [bytes.subarray(0, 8)];
  for (const chunk of pngChunks(bytes)) {
    if (!PNG_METADATA_CHUNKS.has(chunk.type)) parts.push(bytes.subarray(chunk.start, chunk.end));
  }
  return concat(parts);
}

/** Removes EXIF and XMP chunks from a WebP, and clears their flags in the VP8X header. */
export function stripWebp(bytes: Uint8Array): Uint8Array {
  const text = (at: number, length = 4) => String.fromCharCode(...bytes.subarray(at, at + length));
  if (text(0) !== "RIFF" || text(8) !== "WEBP") throw new Error("unsupportedType");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts: Uint8Array[] = [];
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const type = text(offset);
    const size = view.getUint32(offset + 4, true);
    const end = Math.min(bytes.length, offset + 8 + size + (size % 2)); // chunks are padded to even sizes
    if (type !== "EXIF" && type !== "XMP ") {
      const chunk = bytes.slice(offset, end);
      if (type === "VP8X") chunk[8] = (chunk[8] ?? 0) & ~0b0000_1100; // clear EXIF (bit 3) and XMP (bit 2) flags
      parts.push(chunk);
    }
    offset = end;
  }
  const body = concat(parts);
  const out = new Uint8Array(12 + body.length);
  out.set(bytes.subarray(0, 12));
  out.set(body, 12);
  new DataView(out.buffer).setUint32(4, out.length - 8, true);
  return out;
}

export function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

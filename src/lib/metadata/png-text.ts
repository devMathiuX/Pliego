import { concat, isPng, pngChunks } from "./strip";

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Builds an iTXt chunk (UTF-8 text, so accents and emoji survive). */
export function itxtChunk(keyword: string, text: string): Uint8Array {
  const encoder = new TextEncoder();
  // keyword \0 compression-flag(0) compression-method(0) language-tag \0 translated-keyword \0 text
  const data = concat([encoder.encode(keyword), new Uint8Array([0, 0, 0, 0, 0]), encoder.encode(text)]);
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(encoder.encode("iTXt"), 4);
  chunk.set(data, 8);
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
  return chunk;
}

/** Reads tEXt and iTXt entries (uncompressed) from a PNG. */
export function readPngText(bytes: Uint8Array): Record<string, string> {
  const out: Record<string, string> = {};
  if (!isPng(bytes)) return out;
  const latin1 = new TextDecoder("latin1");
  const utf8 = new TextDecoder();
  for (const chunk of pngChunks(bytes)) {
    if (chunk.type !== "tEXt" && chunk.type !== "iTXt") continue;
    const data = bytes.subarray(chunk.dataStart, chunk.dataStart + chunk.length);
    const zero = data.indexOf(0);
    if (zero <= 0) continue;
    const keyword = latin1.decode(data.subarray(0, zero));
    if (chunk.type === "tEXt") {
      out[keyword] = latin1.decode(data.subarray(zero + 1));
    } else if (data[zero + 1] === 0) {
      // Skip compression flag, method, language tag and translated keyword.
      let at = zero + 3;
      at = data.indexOf(0, at) + 1;
      at = data.indexOf(0, at) + 1;
      if (at > 0) out[keyword] = utf8.decode(data.subarray(at));
    }
  }
  return out;
}

/**
 * Sets text fields (standard PNG keywords: Title, Author, Description, Copyright,
 * Creation Time). Empty values remove the field. Other chunks are copied untouched.
 */
export function writePngText(bytes: Uint8Array, fields: Record<string, string>): Uint8Array {
  if (!isPng(bytes)) throw new Error("unsupportedType");
  const keywords = new Set(Object.keys(fields));
  const latin1 = new TextDecoder("latin1");
  const parts: Uint8Array[] = [bytes.subarray(0, 8)];
  for (const chunk of pngChunks(bytes)) {
    if (chunk.type === "tEXt" || chunk.type === "iTXt" || chunk.type === "zTXt") {
      const data = bytes.subarray(chunk.dataStart, chunk.dataStart + chunk.length);
      const keyword = latin1.decode(data.subarray(0, Math.max(0, data.indexOf(0))));
      if (keywords.has(keyword)) continue; // replaced below
    }
    parts.push(bytes.subarray(chunk.start, chunk.end));
    if (chunk.type === "IHDR") {
      for (const [keyword, text] of Object.entries(fields)) {
        if (text.trim()) parts.push(itxtChunk(keyword, text.trim()));
      }
    }
  }
  return concat(parts);
}

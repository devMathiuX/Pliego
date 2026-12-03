/**
 * XMP is an XML packet that most formats store uncompressed (JPEG, PNG iTXt, WebP, AVIF, HEIC,
 * PDF, MP4). Finding it by scanning the bytes works across all of them without a full parser.
 */
const START = "<x:xmpmeta";
const END = "</x:xmpmeta>";

/** Returns the first XMP packet found in the first `limit` bytes, or null. */
export function findXmp(bytes: Uint8Array, limit = 16_000_000): string | null {
  const view = bytes.subarray(0, Math.min(bytes.length, limit));
  // latin1 maps every byte to one char, so indexes match byte offsets.
  const text = new TextDecoder("latin1").decode(view);
  const start = text.indexOf(START);
  if (start < 0) return null;
  const end = text.indexOf(END, start);
  if (end < 0) return null;
  return new TextDecoder().decode(view.subarray(start, end + END.length));
}

/** Reads a simple XMP property, written either as an attribute or as an element. */
export function xmpValue(xmp: string, name: string): string | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const attribute = new RegExp(`${escaped}="([^"]*)"`).exec(xmp);
  if (attribute?.[1]) return decodeEntities(attribute[1]);
  const element = new RegExp(`<${escaped}>([\\s\\S]*?)</${escaped}>`).exec(xmp);
  if (!element?.[1]) return null;
  // Language alternatives / sequences: take the first <rdf:li>.
  const li = /<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/.exec(element[1]);
  return decodeEntities((li?.[1] ?? element[1]).trim()) || null;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

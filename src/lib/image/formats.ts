/**
 * Image formats: detection from file bytes, and what Pliego can read and write.
 * Pure functions, shared by the main thread and the workers.
 */

/** Formats Pliego can write. ICO is only offered by the converter (favicon). */
export const OUTPUT_FORMATS = ["jpeg", "webp", "avif", "png", "ico"] as const;
export type OutputFormat = (typeof OUTPUT_FORMATS)[number];

/** Formats Pliego can read. */
export type InputFormat = Exclude<OutputFormat, "ico"> | "gif" | "bmp" | "heic" | "svg";

export const FORMAT_INFO: Record<
  OutputFormat,
  { label: string; mime: string; extension: string; lossy: boolean; alpha: boolean }
> = {
  jpeg: { label: "JPG", mime: "image/jpeg", extension: "jpg", lossy: true, alpha: false },
  webp: { label: "WebP", mime: "image/webp", extension: "webp", lossy: true, alpha: true },
  avif: { label: "AVIF", mime: "image/avif", extension: "avif", lossy: true, alpha: true },
  png: { label: "PNG", mime: "image/png", extension: "png", lossy: false, alpha: true },
  ico: { label: "ICO", mime: "image/x-icon", extension: "ico", lossy: false, alpha: true },
};

export const INPUT_LABELS: Record<InputFormat, string> = {
  jpeg: "JPG",
  png: "PNG",
  webp: "WebP",
  avif: "AVIF",
  gif: "GIF",
  bmp: "BMP",
  heic: "HEIC",
  svg: "SVG",
};

/** Raster formats (everything except SVG) for the file input's `accept` attribute. */
export const RASTER_ACCEPT =
  "image/jpeg,image/png,image/webp,image/avif,image/gif,image/bmp,image/heic,image/heif," +
  ".jpg,.jpeg,.png,.webp,.avif,.gif,.bmp,.heic,.heif";

export const ALL_IMAGES_ACCEPT = `${RASTER_ACCEPT},image/svg+xml,.svg`;

/** "original" keeps the input format when it can be written, otherwise falls back to WebP or PNG. */
export type FormatChoice = OutputFormat | "original";

const ascii = (bytes: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...bytes.subarray(start, Math.min(end, bytes.length)));

const HEIC_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"]);

/** Reads the ISO-BMFF `ftyp` box: major brand plus compatible brands. */
function ftypBrands(bytes: Uint8Array): string[] {
  if (ascii(bytes, 4, 8) !== "ftyp") return [];
  const size = ((bytes[0] ?? 0) << 24) | ((bytes[1] ?? 0) << 16) | ((bytes[2] ?? 0) << 8) | (bytes[3] ?? 0);
  const brands = [ascii(bytes, 8, 12)];
  for (let offset = 16; offset + 4 <= Math.min(size, bytes.length); offset += 4) {
    brands.push(ascii(bytes, offset, offset + 4));
  }
  return brands;
}

/** Detects an image format from its first bytes (extensions and MIME types can lie). */
export function sniffImageFormat(bytes: Uint8Array): InputFormat | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes[0] === 0x89 && ascii(bytes, 1, 4) === "PNG") return "png";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return "webp";
  const brands = ftypBrands(bytes);
  if (brands.length > 0) {
    if (brands[0] === "avif" || brands[0] === "avis") return "avif";
    if (brands.some((brand) => HEIC_BRANDS.has(brand))) {
      return brands.includes("avif") && !brands.some((b) => b.startsWith("he")) ? "avif" : "heic";
    }
    return null;
  }
  if (ascii(bytes, 0, 4) === "GIF8") return "gif";
  if (ascii(bytes, 0, 2) === "BM") return "bmp";
  // SVG is text: look for an <svg tag near the start (after an optional XML prolog or comments).
  const head = new TextDecoder().decode(bytes.subarray(0, 2048)).trimStart();
  if (head.startsWith("<") && /<svg[\s>]/i.test(head)) return "svg";
  return null;
}

/** Resolves the "original" choice to a format Pliego can write. */
export function resolveOutputFormat(choice: FormatChoice, input: InputFormat): OutputFormat {
  if (choice !== "original") return choice;
  switch (input) {
    case "jpeg":
    case "png":
    case "webp":
    case "avif":
      return input;
    case "heic":
      return "jpeg";
    case "gif":
    case "svg":
      return "png";
    case "bmp":
      return "webp";
  }
}

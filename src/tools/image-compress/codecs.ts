/** Value of the file input's `accept` attribute: every format the compressor can read. */
export const ACCEPT =
  "image/jpeg,image/png,image/webp,image/avif,image/gif,image/bmp,.jpg,.jpeg,.png,.webp,.avif,.gif,.bmp";

/** Output formats the compressor can write. */
export const OUTPUT_FORMATS = ["jpeg", "webp", "avif", "png"] as const;
export type OutputFormat = (typeof OUTPUT_FORMATS)[number];

/** Formats we can recognize from the file's first bytes. */
export type ImageFormat = OutputFormat | "gif" | "bmp";

export const FORMAT_INFO: Record<
  OutputFormat,
  { label: string; mime: string; extension: string; lossy: boolean }
> = {
  jpeg: { label: "JPG", mime: "image/jpeg", extension: "jpg", lossy: true },
  webp: { label: "WebP", mime: "image/webp", extension: "webp", lossy: true },
  avif: { label: "AVIF", mime: "image/avif", extension: "avif", lossy: true },
  png: { label: "PNG", mime: "image/png", extension: "png", lossy: false },
};

/** "original" keeps the input format when it can be written, otherwise falls back to WebP or PNG. */
export type FormatChoice = OutputFormat | "original";

export interface CompressOptions {
  format: FormatChoice;
  /** 1–100. Ignored for PNG, which is lossless. */
  quality: number;
}

export const DEFAULT_OPTIONS: CompressOptions = { format: "original", quality: 75 };

export function isCompressOptions(value: unknown): value is CompressOptions {
  if (typeof value !== "object" || value === null) return false;
  const { format, quality } = value as Record<string, unknown>;
  return (
    (format === "original" || OUTPUT_FORMATS.includes(format as OutputFormat)) &&
    typeof quality === "number" &&
    quality >= 1 &&
    quality <= 100
  );
}

const ascii = (bytes: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...bytes.subarray(start, end));

/** Detects an image format from its magic bytes (file extensions and MIME types can lie). */
export function sniffImageFormat(bytes: Uint8Array): ImageFormat | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes[0] === 0x89 && ascii(bytes, 1, 4) === "PNG") return "png";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return "webp";
  if (ascii(bytes, 4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(bytes, 8, 12))) return "avif";
  if (ascii(bytes, 0, 4) === "GIF8") return "gif";
  if (ascii(bytes, 0, 2) === "BM") return "bmp";
  return null;
}

/** Resolves the "original" choice to a concrete output format. */
export function resolveOutputFormat(choice: FormatChoice, input: ImageFormat): OutputFormat {
  if (choice !== "original") return choice;
  if (input === "gif" || input === "bmp") return input === "gif" ? "png" : "webp";
  return input;
}

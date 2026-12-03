/// <reference lib="webworker" />
/**
 * Decoding and encoding, for use inside Web Workers. Every WASM codec is imported on demand,
 * so a tool only downloads the codecs it actually uses.
 */
import { FORMAT_INFO, type InputFormat, type OutputFormat } from "./formats";
import { encodeIco, ICO_SIZES } from "./ico";
import { encodeAvif, optimisePng } from "./single-thread-codecs";

function imageDataFromBitmap(bitmap: ImageBitmap): ImageData {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("decodeFailed");
  context.drawImage(bitmap, 0, 0);
  return context.getImageData(0, 0, bitmap.width, bitmap.height);
}

/** Native decode: fast, and applies the EXIF orientation of phone photos. */
async function decodeNative(buffer: ArrayBuffer, format: InputFormat): Promise<ImageData> {
  const mime = format === "jpeg" ? "image/jpeg" : format === "svg" ? "image/svg+xml" : `image/${format}`;
  const bitmap = await createImageBitmap(new Blob([buffer], { type: mime }));
  try {
    return imageDataFromBitmap(bitmap);
  } finally {
    bitmap.close();
  }
}

/** WASM decode, for browsers whose native decoder lacks the format. */
async function decodeWasm(buffer: ArrayBuffer, format: InputFormat): Promise<ImageData> {
  switch (format) {
    case "jpeg":
      return (await import("@jsquash/jpeg")).decode(buffer, { preserveOrientation: true });
    case "png":
      return (await import("@jsquash/png")).decode(buffer);
    case "webp":
      return (await import("@jsquash/webp")).decode(buffer);
    case "avif": {
      const image = await (await import("@jsquash/avif/decode.js")).default(buffer);
      if (!image) throw new Error("decodeFailed");
      return image;
    }
    case "heic": {
      // libheif (LGPL-3.0), loaded only when someone opens a HEIC file.
      const { heicTo } = await import("heic-to");
      const bitmap = await heicTo({ blob: new Blob([buffer], { type: "image/heic" }), type: "bitmap" });
      try {
        return imageDataFromBitmap(bitmap);
      } finally {
        bitmap.close();
      }
    }
    default:
      throw new Error("decodeFailed");
  }
}

/**
 * Decodes any supported raster format to RGBA pixels. SVG can't be decoded in a worker
 * (no DOM), so the main thread rasterizes it first; see `rasterizeSvg` in client.ts.
 */
export async function decode(buffer: ArrayBuffer, format: InputFormat): Promise<ImageData> {
  // Most browsers can't decode HEIC natively; Safari can, but libheif is consistent everywhere.
  if (format === "heic") return decodeWasm(buffer, format);
  try {
    return await decodeNative(buffer, format);
  } catch {
    try {
      return await decodeWasm(buffer, format);
    } catch {
      throw new Error("decodeFailed");
    }
  }
}

/** JPEG has no transparency: paint transparent pixels over a background color instead of black. */
export function flatten(image: ImageData, background: [number, number, number] = [255, 255, 255]): ImageData {
  const data = image.data;
  const [r, g, b] = background;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = (data[i + 3] ?? 255) / 255;
    if (alpha === 1) continue;
    data[i] = Math.round((data[i] ?? 0) * alpha + r * (1 - alpha));
    data[i + 1] = Math.round((data[i + 1] ?? 0) * alpha + g * (1 - alpha));
    data[i + 2] = Math.round((data[i + 2] ?? 0) * alpha + b * (1 - alpha));
    data[i + 3] = 255;
  }
  return image;
}

function toCanvas(image: ImageData): OffscreenCanvas {
  const canvas = new OffscreenCanvas(image.width, image.height);
  canvas.getContext("2d")?.putImageData(image, 0, 0);
  return canvas;
}

/** Square favicon sizes, each fitted (contain) on a transparent background. */
async function encodeIcoFrom(image: ImageData): Promise<ArrayBuffer> {
  const source = toCanvas(image);
  const sizes = ICO_SIZES.filter((size) => size <= Math.max(image.width, image.height, 16));
  const entries = await Promise.all(
    sizes.map(async (size) => {
      const canvas = new OffscreenCanvas(size, size);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("encodeFailed");
      context.imageSmoothingQuality = "high";
      const scale = Math.min(size / image.width, size / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      context.drawImage(source, (size - width) / 2, (size - height) / 2, width, height);
      const blob = await canvas.convertToBlob({ type: "image/png" });
      return { size, png: new Uint8Array(await blob.arrayBuffer()) };
    }),
  );
  return encodeIco(entries).buffer as ArrayBuffer;
}

/** Encodes RGBA pixels. `quality` (1–100) only applies to lossy formats. */
export async function encode(image: ImageData, format: OutputFormat, quality: number): Promise<ArrayBuffer> {
  try {
    switch (format) {
      case "jpeg":
        return await (await import("@jsquash/jpeg")).encode(flatten(image), { quality });
      case "webp":
        return await (await import("@jsquash/webp")).encode(image, { quality });
      case "avif":
        // speed 7 trades a little size for much faster encoding on phones.
        return await encodeAvif(image, { quality, speed: 7 });
      case "png":
        return await optimisePng(image, 2);
      case "ico":
        return await encodeIcoFrom(image);
    }
  } catch (error) {
    if (error instanceof RangeError) throw new Error("outOfMemory");
    if (error instanceof Error && error.message === "encodeFailed") throw error;
    throw new Error("encodeFailed");
  }
}

export const mimeOf = (format: OutputFormat) => FORMAT_INFO[format].mime;

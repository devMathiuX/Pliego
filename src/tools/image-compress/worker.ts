/// <reference lib="webworker" />
/**
 * Image compression worker. Runs off the main thread so the UI never freezes.
 * Codecs (MozJPEG, libwebp, libavif, OxiPNG compiled to WASM by jSquash) are imported
 * on demand, so only the one actually used is downloaded.
 */
import { expose, transfer } from "comlink";
import {
  resolveOutputFormat,
  sniffImageFormat,
  type CompressOptions,
  type ImageFormat,
  type OutputFormat,
} from "./codecs";
import { encodeAvif, optimisePng } from "./single-thread-codecs";

export interface CompressResult {
  buffer: ArrayBuffer;
  format: OutputFormat;
  /** True when re-encoding made the file bigger, so the original bytes were kept. */
  keptOriginal: boolean;
}

/** Native decode: fast, and applies the EXIF orientation of phone photos. */
async function decodeNative(buffer: ArrayBuffer, format: ImageFormat): Promise<ImageData> {
  const mime = format === "jpeg" ? "image/jpeg" : `image/${format}`;
  const bitmap = await createImageBitmap(new Blob([buffer], { type: mime }));
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("decodeFailed");
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

/** WASM decode, for browsers whose native decoder lacks the format (e.g. older Safari and AVIF). */
async function decodeWasm(buffer: ArrayBuffer, format: ImageFormat): Promise<ImageData> {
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
    default:
      throw new Error("decodeFailed");
  }
}

/** JPEG has no transparency: paint transparent pixels over white instead of black. */
function flattenOnWhite(image: ImageData): ImageData {
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = (data[i + 3] ?? 255) / 255;
    if (alpha === 1) continue;
    data[i] = Math.round((data[i] ?? 0) * alpha + 255 * (1 - alpha));
    data[i + 1] = Math.round((data[i + 1] ?? 0) * alpha + 255 * (1 - alpha));
    data[i + 2] = Math.round((data[i + 2] ?? 0) * alpha + 255 * (1 - alpha));
    data[i + 3] = 255;
  }
  return image;
}

async function encode(image: ImageData, format: OutputFormat, quality: number): Promise<ArrayBuffer> {
  switch (format) {
    case "jpeg":
      return (await import("@jsquash/jpeg")).encode(flattenOnWhite(image), { quality });
    case "webp":
      return (await import("@jsquash/webp")).encode(image, { quality });
    case "avif":
      // speed 7 trades a little size for much faster encoding on phones.
      return encodeAvif(image, { quality, speed: 7 });
    case "png":
      return optimisePng(image, 2);
  }
}

const api = {
  async compress(
    buffer: ArrayBuffer,
    options: CompressOptions,
    onProgress: (progress: number) => void,
  ): Promise<CompressResult> {
    const input = sniffImageFormat(new Uint8Array(buffer));
    if (!input) throw new Error("unsupportedType");
    const format = resolveOutputFormat(options.format, input);
    onProgress(0.1);

    let image: ImageData;
    try {
      image = await decodeNative(buffer, input);
    } catch {
      try {
        image = await decodeWasm(buffer, input);
      } catch {
        throw new Error("decodeFailed");
      }
    }
    onProgress(0.4);

    let output: ArrayBuffer;
    try {
      output = await encode(image, format, options.quality);
    } catch (error) {
      if (error instanceof RangeError) throw new Error("outOfMemory");
      throw new Error("encodeFailed");
    }
    onProgress(1);

    // Re-encoding an already optimized file in the same format can make it bigger: keep the original.
    if (format === input && output.byteLength >= buffer.byteLength) {
      return transfer({ buffer, format, keptOriginal: true }, [buffer]);
    }
    return transfer({ buffer: output, format, keptOriginal: false }, [output]);
  },
};

export type ImageCompressWorker = typeof api;

expose(api);

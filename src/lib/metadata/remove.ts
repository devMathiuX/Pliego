import { sniffImageFormat } from "@/lib/image/formats";
import { stripJpeg, stripPng, stripWebp } from "./strip";

/** Formats whose metadata Pliego removes without touching a single pixel. */
export const LOSSLESS_STRIP_FORMATS = ["jpeg", "png", "webp"] as const;

/**
 * Removes metadata from an image. JPEG, PNG and WebP are cleaned losslessly; other formats
 * (AVIF, HEIC, GIF…) return null so the caller can re-encode them, which drops everything.
 */
export function stripImage(bytes: Uint8Array): Uint8Array | null {
  switch (sniffImageFormat(bytes)) {
    case "jpeg":
      return stripJpeg(bytes);
    case "png":
      return stripPng(bytes);
    case "webp":
      return stripWebp(bytes);
    default:
      return null;
  }
}

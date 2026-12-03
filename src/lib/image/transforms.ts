/// <reference lib="webworker" />
import { centeredCrop, computeResize, placeAt, toPixelRect, type RelativeRect, type ResizeSpec } from "./geometry";
import type { WatermarkSpec } from "./job";

function canvasFrom(image: ImageData): OffscreenCanvas {
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("unknown");
  context.putImageData(image, 0, 0);
  return canvas;
}

function readPixels(canvas: OffscreenCanvas): ImageData {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("unknown");
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

/** High-quality resize (Lanczos3, from Squoosh, compiled to WASM). */
export async function resize(image: ImageData, spec: ResizeSpec): Promise<ImageData> {
  const target = computeResize(image, spec);
  if (target.width === image.width && target.height === image.height) return image;
  const { default: resizeWasm } = await import("@jsquash/resize");
  return resizeWasm(image, {
    width: target.width,
    height: target.height,
    method: "lanczos3",
    fitMethod: "stretch",
    premultiply: true,
    linearRGB: true,
  });
}

/**
 * Crops to a relative rectangle. If `ratio` is set and the image has a different shape
 * than the one the rectangle was drawn on, falls back to a centered crop at that ratio.
 */
export function crop(image: ImageData, rect: RelativeRect, ratio: number | null): ImageData {
  let relative = rect;
  if (ratio) {
    const pixels = toPixelRect(image, rect);
    if (Math.abs(pixels.width / pixels.height - ratio) > 0.02) relative = centeredCrop(image, ratio);
  }
  const area = toPixelRect(image, relative);
  const canvas = canvasFrom(image);
  const out = new OffscreenCanvas(area.width, area.height);
  out.getContext("2d")?.drawImage(canvas, area.x, area.y, area.width, area.height, 0, 0, area.width, area.height);
  return readPixels(out);
}

/** Stamps a text or image watermark. */
export async function watermark(image: ImageData, spec: WatermarkSpec): Promise<ImageData> {
  const canvas = canvasFrom(image);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("unknown");

  // Build the mark once, on its own canvas.
  const markWidth = Math.max(8, Math.round(image.width * spec.scale));
  let mark: OffscreenCanvas;
  if (spec.kind === "image" && spec.image) {
    const bitmap = await createImageBitmap(new Blob([spec.image]));
    const height = Math.max(1, Math.round((bitmap.height / bitmap.width) * markWidth));
    mark = new OffscreenCanvas(markWidth, height);
    const markContext = mark.getContext("2d");
    if (!markContext) throw new Error("unknown");
    markContext.imageSmoothingQuality = "high";
    markContext.drawImage(bitmap, 0, 0, markWidth, height);
    bitmap.close();
  } else {
    const text = spec.text.trim() || "©";
    const probe = new OffscreenCanvas(1, 1).getContext("2d");
    if (!probe) throw new Error("unknown");
    const font = (size: number) => `600 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    probe.font = font(100);
    const measured = probe.measureText(text).width || 100;
    const fontSize = Math.max(8, (100 * markWidth) / measured);
    const height = Math.ceil(fontSize * 1.3);
    mark = new OffscreenCanvas(markWidth, height);
    const markContext = mark.getContext("2d");
    if (!markContext) throw new Error("unknown");
    markContext.font = font(fontSize);
    markContext.fillStyle = spec.color;
    markContext.textBaseline = "middle";
    markContext.textAlign = "center";
    // A soft shadow keeps the text readable on both light and dark photos.
    markContext.shadowColor = "rgba(0,0,0,0.35)";
    markContext.shadowBlur = Math.max(2, fontSize / 12);
    markContext.fillText(text, markWidth / 2, height / 2, markWidth);
  }

  context.globalAlpha = Math.min(1, Math.max(0, spec.opacity));
  const radians = (spec.rotation * Math.PI) / 180;
  const drawAt = (x: number, y: number) => {
    context.save();
    context.translate(x, y);
    context.rotate(radians);
    context.drawImage(mark, -mark.width / 2, -mark.height / 2);
    context.restore();
  };

  if (spec.tile) {
    const stepX = mark.width * 1.6;
    const stepY = Math.max(mark.height * 3, mark.width * 0.8);
    for (let y = stepY / 2; y < image.height + stepY; y += stepY) {
      const offset = (Math.round(y / stepY) % 2) * (stepX / 2);
      for (let x = -offset; x < image.width + stepX; x += stepX) drawAt(x, y);
    }
  } else {
    const margin = Math.round(Math.min(image.width, image.height) * 0.04);
    const { x, y } = placeAt(image, mark, spec.position, margin);
    drawAt(x, y);
  }
  return readPixels(canvas);
}

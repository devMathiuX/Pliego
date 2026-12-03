/** Pure geometry helpers for image transforms (unit-tested). */

export interface Size {
  width: number;
  height: number;
}

/** Rectangle relative to the image: every value goes from 0 to 1. */
export interface RelativeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ResizeSpec =
  | { mode: "percent"; percent: number }
  | { mode: "pixels"; width?: number; height?: number; keepAspect: boolean };

const clampSize = (value: number) => Math.max(1, Math.round(value));

/**
 * Target size for a resize. With `keepAspect`, a missing side is derived from the other;
 * if both are given, the image fits inside that box. Upscaling is allowed, because people
 * sometimes need an exact size.
 */
export function computeResize(source: Size, spec: ResizeSpec): Size {
  if (spec.mode === "percent") {
    const factor = Math.max(0.01, spec.percent / 100);
    return { width: clampSize(source.width * factor), height: clampSize(source.height * factor) };
  }
  const { width, height, keepAspect } = spec;
  if (!width && !height) return { ...source };
  if (!keepAspect) {
    return { width: clampSize(width ?? source.width), height: clampSize(height ?? source.height) };
  }
  if (width && !height) {
    return { width: clampSize(width), height: clampSize((source.height * width) / source.width) };
  }
  if (height && !width) {
    return { width: clampSize((source.width * height) / source.height), height: clampSize(height) };
  }
  const scale = Math.min((width ?? source.width) / source.width, (height ?? source.height) / source.height);
  return { width: clampSize(source.width * scale), height: clampSize(source.height * scale) };
}

/** Largest centered rectangle with the given aspect ratio (width / height), as a relative rect. */
export function centeredCrop(source: Size, ratio: number): RelativeRect {
  const sourceRatio = source.width / source.height;
  if (sourceRatio > ratio) {
    const width = ratio / sourceRatio;
    return { x: (1 - width) / 2, y: 0, width, height: 1 };
  }
  const height = sourceRatio / ratio;
  return { x: 0, y: (1 - height) / 2, width: 1, height };
}

/** Converts a relative rect to whole pixels, clamped to the image. */
export function toPixelRect(source: Size, rect: RelativeRect): PixelRect {
  const x = Math.min(source.width - 1, Math.max(0, Math.round(rect.x * source.width)));
  const y = Math.min(source.height - 1, Math.max(0, Math.round(rect.y * source.height)));
  const width = Math.min(source.width - x, Math.max(1, Math.round(rect.width * source.width)));
  const height = Math.min(source.height - y, Math.max(1, Math.round(rect.height * source.height)));
  return { x, y, width, height };
}

export const POSITIONS = [
  "top-left",
  "top",
  "top-right",
  "left",
  "center",
  "right",
  "bottom-left",
  "bottom",
  "bottom-right",
] as const;
export type Position = (typeof POSITIONS)[number];

/** Center point of an item of `item` size placed at `position` with `margin` pixels from the edges. */
export function placeAt(canvas: Size, item: Size, position: Position, margin: number): { x: number; y: number } {
  const column = position.endsWith("left") ? 0 : position.endsWith("right") ? 2 : 1;
  const row = position.startsWith("top") ? 0 : position.startsWith("bottom") ? 2 : 1;
  const xs = [margin + item.width / 2, canvas.width / 2, canvas.width - margin - item.width / 2];
  const ys = [margin + item.height / 2, canvas.height / 2, canvas.height - margin - item.height / 2];
  return { x: xs[column] ?? canvas.width / 2, y: ys[row] ?? canvas.height / 2 };
}

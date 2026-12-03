import type { FormatChoice, OutputFormat } from "./formats";
import type { Position, RelativeRect, ResizeSpec } from "./geometry";

/** Text or image stamped on top of the picture. */
export interface WatermarkSpec {
  kind: "text" | "image";
  text: string;
  /** Hex color for text, e.g. "#ffffff". */
  color: string;
  /** Encoded logo (PNG/JPG/WebP/SVG rasterized to PNG). */
  image?: ArrayBuffer;
  position: Position;
  /** 0–1 */
  opacity: number;
  /** Degrees, -180 to 180. */
  rotation: number;
  /** Width of the mark relative to the picture width, 0.05–1. */
  scale: number;
  /** Repeat the mark across the whole picture. */
  tile: boolean;
}

export type ImageStep =
  | ({ type: "resize" } & { spec: ResizeSpec })
  | { type: "crop"; rect: RelativeRect; ratio: number | null }
  | { type: "watermark"; spec: WatermarkSpec };

export interface ImageJob {
  steps: ImageStep[];
  format: FormatChoice;
  /** 1–100, for lossy formats. */
  quality: number;
  /** Background for formats without transparency (JPG), as hex. */
  background?: string;
  /**
   * When nothing but re-encoding happens and the result is bigger than the input in the
   * same format, return the original bytes (used by the compressor).
   */
  keepOriginalIfLarger?: boolean;
}

export interface ImageJobResult {
  buffer: ArrayBuffer;
  format: OutputFormat;
  width: number;
  height: number;
  keptOriginal: boolean;
}

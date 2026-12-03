/// <reference lib="webworker" />
/**
 * One worker for every image tool: decode → transform steps → encode.
 * Runs off the main thread so the page never freezes.
 */
import { expose, transfer } from "comlink";
import { decode, encode, flatten } from "./codecs";
import { resolveOutputFormat, sniffImageFormat } from "./formats";
import type { ImageJob, ImageJobResult } from "./job";
import { crop, resize, watermark } from "./transforms";

const hexToRgb = (hex: string): [number, number, number] => {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

const api = {
  async run(buffer: ArrayBuffer, job: ImageJob, onProgress: (progress: number) => void): Promise<ImageJobResult> {
    const input = sniffImageFormat(new Uint8Array(buffer));
    if (!input || input === "svg") throw new Error("unsupportedType");
    const format = resolveOutputFormat(job.format, input);
    onProgress(0.1);

    let image = await decode(buffer, input);
    onProgress(0.35);

    for (const step of job.steps) {
      if (step.type === "resize") image = await resize(image, step.spec);
      else if (step.type === "crop") image = crop(image, step.rect, step.ratio);
      else image = await watermark(image, step.spec);
    }
    onProgress(0.55);

    if (format === "jpeg" && job.background) {
      image = flatten(image, hexToRgb(job.background));
    }
    const output = await encode(image, format, job.quality);
    onProgress(1);

    const { width, height } = image;
    if (
      job.keepOriginalIfLarger &&
      job.steps.length === 0 &&
      format === input &&
      output.byteLength >= buffer.byteLength
    ) {
      return transfer({ buffer, format, width, height, keptOriginal: true }, [buffer]);
    }
    return transfer({ buffer: output, format, width, height, keptOriginal: false }, [output]);
  },

  /** Reads the pixel size without encoding anything (used for previews and resize hints). */
  async measure(buffer: ArrayBuffer): Promise<{ width: number; height: number }> {
    const input = sniffImageFormat(new Uint8Array(buffer));
    if (!input || input === "svg") throw new Error("unsupportedType");
    const image = await decode(buffer, input);
    return { width: image.width, height: image.height };
  },
};

export type ImageWorkerApi = typeof api;

expose(api);

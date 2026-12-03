"use client";

import { useEffect, useMemo } from "react";
import { proxy, transfer } from "comlink";
import type { Processor } from "@/components/file-queue/use-file-queue";
import { PliegoError } from "@/lib/errors";
import { replaceExtension } from "@/lib/file-name";
import { WorkerHandle } from "@/lib/worker-client";
import { FORMAT_INFO, sniffImageFormat } from "./formats";
import type { ImageJob } from "./job";
import type { ImageWorkerApi } from "./image.worker";

/** Longest side used when an SVG has no intrinsic size. */
const SVG_FALLBACK_SIZE = 1024;

/**
 * Rasterizes an SVG to PNG on the main thread (workers have no DOM to render SVG).
 * The SVG is loaded as an <img>, so its scripts never run.
 */
export async function rasterizeSvg(file: Blob, minSide = SVG_FALLBACK_SIZE): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([file], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    let width = img.naturalWidth || SVG_FALLBACK_SIZE;
    let height = img.naturalHeight || SVG_FALLBACK_SIZE;
    // Vector art scales for free: render small SVGs (icons) at a useful size.
    const scale = Math.max(1, minSide / Math.max(width, height));
    width = Math.round(width * scale);
    height = Math.round(height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new PliegoError("decodeFailed");
    context.drawImage(img, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new PliegoError("decodeFailed"))), "image/png"),
    );
  } catch (error) {
    if (error instanceof PliegoError) throw error;
    throw new PliegoError("decodeFailed");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Reads a file's bytes, rasterizing SVG to PNG first. */
export async function readImageBytes(file: Blob): Promise<ArrayBuffer> {
  const head = new Uint8Array(await file.slice(0, 2048).arrayBuffer());
  const source = sniffImageFormat(head) === "svg" ? await rasterizeSvg(file) : file;
  return source.arrayBuffer();
}

/** One image worker per tool instance, terminated when the tool unmounts. */
export function useImageWorker(): WorkerHandle<ImageWorkerApi> {
  const handle = useMemo(
    () =>
      new WorkerHandle<ImageWorkerApi>(
        () => new Worker(new URL("./image.worker.ts", import.meta.url), { type: "module" }),
      ),
    [],
  );
  useEffect(() => () => handle.terminate(), [handle]);
  return handle;
}

/**
 * Builds a queue processor that runs `getJob(file)` in the image worker.
 * Canceling terminates the worker (the only way to stop a WASM codec mid-run).
 */
export function createImageProcessor(
  worker: WorkerHandle<ImageWorkerApi>,
  getJob: (file: File) => ImageJob,
  options: { suffix?: string } = {},
): Processor {
  return async (file, { signal, onProgress }) => {
    const job = getJob(file);
    const input = await readImageBytes(file);
    if (signal.aborted) throw new PliegoError("canceled");

    const aborted = new Promise<never>((_, reject) => {
      signal.addEventListener(
        "abort",
        () => {
          worker.terminate();
          reject(new PliegoError("canceled"));
        },
        { once: true },
      );
    });
    aborted.catch(() => {}); // handled by the race below

    const result = await Promise.race([
      worker.api.run(transfer(input, [input]), job, proxy(onProgress)),
      aborted,
    ]);
    const info = FORMAT_INFO[result.format];
    const base = options.suffix ? replaceExtension(file.name, "").slice(0, -1) + options.suffix : file.name;
    return {
      blob: new Blob([result.buffer], { type: info.mime }),
      name: replaceExtension(base, info.extension),
      note: result.keptOriginal ? "keptOriginal" : undefined,
      width: result.width,
      height: result.height,
    };
  };
}

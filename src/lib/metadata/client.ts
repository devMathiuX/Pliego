"use client";

import { PliegoError } from "@/lib/errors";
import { createImageProcessor } from "@/lib/image/client";
import type { ImageWorkerApi } from "@/lib/image/image.worker";
import type { WorkerHandle } from "@/lib/worker-client";
import type { Processor } from "@/components/file-queue/use-file-queue";
import { stripImage } from "./remove";

/**
 * Queue processor that removes metadata. JPEG, PNG and WebP are cleaned without touching
 * the pixels; other formats are re-encoded (HEIC becomes JPG), which also drops everything.
 */
export function createStripProcessor(worker: WorkerHandle<ImageWorkerApi>): Processor {
  const reencode = createImageProcessor(worker, () => ({ steps: [], format: "original", quality: 92 }));
  return async (file, context) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (context.signal.aborted) throw new PliegoError("canceled");
    const clean = stripImage(bytes);
    if (clean) {
      context.onProgress(1);
      return { blob: new Blob([clean as Uint8Array<ArrayBuffer>], { type: file.type || "application/octet-stream" }), name: file.name };
    }
    const result = await reencode(file, context);
    return { ...result, note: "reencoded" };
  };
}

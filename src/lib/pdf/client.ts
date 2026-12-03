"use client";

import { useEffect, useState } from "react";
import { PliegoError } from "@/lib/errors";
import { WorkerHandle } from "@/lib/worker-client";
import type { GhostscriptWorkerApi } from "./ghostscript.worker";
import type { PdfWorkerApi } from "./pdf.worker";

function useWorker<T>(factory: () => Worker, idleMs?: number): WorkerHandle<T> {
  const [handle] = useState(() => new WorkerHandle<T>(factory, idleMs));
  useEffect(() => () => handle.terminate(), [handle]);
  return handle;
}

export function usePdfWorker() {
  return useWorker<PdfWorkerApi>(() => new Worker(new URL("./pdf.worker.ts", import.meta.url), { type: "module" }));
}

export function useGhostscriptWorker() {
  return useWorker<GhostscriptWorkerApi>(
    () => new Worker(new URL("./ghostscript.worker.ts", import.meta.url), { type: "module" }),
  );
}

export async function readBytes(file: Blob): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

/**
 * Runs a worker call that can be canceled: aborting terminates the worker
 * (the only way to stop pdf-lib or Ghostscript mid-run).
 */
export async function withAbort<T>(handle: WorkerHandle<unknown>, signal: AbortSignal, run: () => Promise<T>): Promise<T> {
  if (signal.aborted) throw new PliegoError("canceled");
  const onAbort = () => handle.terminate();
  signal.addEventListener("abort", onAbort, { once: true });
  try {
    return await run();
  } catch (error) {
    if (signal.aborted) throw new PliegoError("canceled");
    throw error;
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

export const PDF_ACCEPT = "application/pdf,.pdf";

/** "report.pdf" → "report-<suffix>.<ext>" */
export function outputName(name: string, suffix: string, extension = "pdf"): string {
  const base = name.replace(/\.[^.]+$/, "") || "pliego";
  return `${base}${suffix}.${extension}`;
}

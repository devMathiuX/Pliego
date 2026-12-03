"use client";

import { useEffect, useState } from "react";
import { WorkerHandle } from "@/lib/worker-client";
import type { ArchiveWorkerApi } from "./archive.worker";

export function useArchiveWorker(): WorkerHandle<ArchiveWorkerApi> {
  const [handle] = useState(
    () => new WorkerHandle<ArchiveWorkerApi>(() => new Worker(new URL("./archive.worker.ts", import.meta.url), { type: "module" }), 300_000),
  );
  useEffect(() => () => handle.terminate(), [handle]);
  return handle;
}

/** Path inside the ZIP: keeps the folder structure when a whole folder was chosen. */
export function archivePath(file: File): string {
  const relative = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
  return relative && relative.length > 0 ? relative : file.name;
}

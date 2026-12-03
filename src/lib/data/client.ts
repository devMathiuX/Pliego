"use client";

import { useEffect, useState } from "react";
import { WorkerHandle } from "@/lib/worker-client";
import type { DataWorkerApi } from "./data.worker";

export function useDataWorker(): WorkerHandle<DataWorkerApi> {
  const [handle] = useState(
    () => new WorkerHandle<DataWorkerApi>(() => new Worker(new URL("./data.worker.ts", import.meta.url), { type: "module" }), 120_000),
  );
  useEffect(() => () => handle.terminate(), [handle]);
  return handle;
}

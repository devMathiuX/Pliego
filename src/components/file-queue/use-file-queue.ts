"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { toErrorCode, type ErrorCode } from "@/lib/errors";

export type QueueStatus = "queued" | "processing" | "done" | "error";

export interface QueueResult {
  blob: Blob;
  /** File name for the download. */
  name: string;
  /** Optional tool-specific note key, e.g. "keptOriginal". */
  note?: string;
  /** Pixel size of image results. */
  width?: number;
  height?: number;
}

export interface QueueItem {
  id: string;
  file: File;
  status: QueueStatus;
  /** 0–1 while processing. */
  progress: number;
  result?: QueueResult;
  error?: ErrorCode;
}

export interface ProcessContext {
  signal: AbortSignal;
  onProgress: (progress: number) => void;
}

/** Processes one file. Must reject (ideally with a PliegoError) on failure or abort. */
export type Processor = (file: File, context: ProcessContext) => Promise<QueueResult>;

type Action =
  | { type: "add"; items: QueueItem[] }
  | { type: "start"; id: string }
  | { type: "progress"; id: string; progress: number }
  | { type: "done"; id: string; result: QueueResult }
  | { type: "error"; id: string; error: ErrorCode }
  | { type: "requeue"; ids: string[] }
  | { type: "remove"; id: string }
  | { type: "clear" };

function reducer(items: QueueItem[], action: Action): QueueItem[] {
  const update = (id: string, patch: Partial<QueueItem>) =>
    items.map((item) => (item.id === id ? { ...item, ...patch } : item));

  switch (action.type) {
    case "add":
      return [...items, ...action.items];
    case "start":
      return update(action.id, { status: "processing", progress: 0, error: undefined });
    case "progress":
      return update(action.id, { progress: action.progress });
    case "done":
      return update(action.id, { status: "done", progress: 1, result: action.result });
    case "error":
      return update(action.id, { status: "error", error: action.error });
    case "requeue":
      return items.map((item) =>
        action.ids.includes(item.id)
          ? { ...item, status: "queued", progress: 0, result: undefined, error: undefined }
          : item,
      );
    case "remove":
      return items.filter((item) => item.id !== action.id);
    case "clear":
      return [];
  }
}

let counter = 0;
const nextId = () => `f${Date.now().toString(36)}-${(counter++).toString(36)}`;

export interface RejectedFile {
  file: File;
  error: ErrorCode;
}

/**
 * Batch queue: files are processed one at a time (to keep memory bounded on phones),
 * each with its own status, progress and result. Every item can be canceled or retried.
 */
export function useFileQueue(
  processor: Processor,
  options: {
    onIdle?: () => void;
    /** false: files wait in the queue until `start()` is called (e.g. after choosing a crop). */
    autoStart?: boolean;
  } = {},
) {
  const autoStart = options.autoStart ?? true;
  const [items, dispatch] = useReducer(reducer, []);
  const [running, setRunning] = useState(autoStart);
  const processorRef = useRef(processor);
  const onIdleRef = useRef(options.onIdle);
  const controllers = useRef(new Map<string, AbortController>());

  useEffect(() => {
    processorRef.current = processor;
    onIdleRef.current = options.onIdle;
  });

  // Start the next queued file whenever nothing is running.
  useEffect(() => {
    if (!running) return;
    if (items.some((item) => item.status === "processing")) return;
    const next = items.find((item) => item.status === "queued");
    if (!next) {
      if (items.length > 0) onIdleRef.current?.();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the batch finished; wait for the next start()
      if (!autoStart) setRunning(false);
      return;
    }

    const controller = new AbortController();
    controllers.current.set(next.id, controller);
    dispatch({ type: "start", id: next.id });

    let lastProgress = 0;
    processorRef
      .current(next.file, {
        signal: controller.signal,
        onProgress: (progress) => {
          // Avoid flooding React with tiny updates.
          if (progress - lastProgress < 0.02 && progress < 1) return;
          lastProgress = progress;
          if (!controller.signal.aborted) dispatch({ type: "progress", id: next.id, progress });
        },
      })
      .then((result) => {
        if (!controller.signal.aborted) dispatch({ type: "done", id: next.id, result });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (process.env.NODE_ENV !== "production") console.error(error);
        dispatch({ type: "error", id: next.id, error: toErrorCode(error) });
      })
      .finally(() => controllers.current.delete(next.id));
  }, [items, running, autoStart]);

  // Abort everything still running when the tool unmounts.
  useEffect(() => {
    const running = controllers.current;
    return () => running.forEach((controller) => controller.abort());
  }, []);

  const add = useCallback((files: File[], rejected: RejectedFile[] = []) => {
    const accepted: QueueItem[] = files.map((file) => ({
      id: nextId(),
      file,
      status: "queued",
      progress: 0,
    }));
    const failed: QueueItem[] = rejected.map(({ file, error }) => ({
      id: nextId(),
      file,
      status: "error",
      progress: 0,
      error,
    }));
    dispatch({ type: "add", items: [...accepted, ...failed] });
  }, []);

  const cancel = useCallback((id: string) => {
    const controller = controllers.current.get(id);
    if (controller) {
      controller.abort();
      controllers.current.delete(id);
    }
    dispatch({ type: "error", id, error: "canceled" });
  }, []);

  const remove = useCallback((id: string) => {
    controllers.current.get(id)?.abort();
    controllers.current.delete(id);
    dispatch({ type: "remove", id });
  }, []);

  const clear = useCallback(() => {
    controllers.current.forEach((controller) => controller.abort());
    controllers.current.clear();
    dispatch({ type: "clear" });
  }, []);

  // Retrying is an explicit request, so it starts right away even without autoStart.
  const retry = useCallback((id: string) => {
    dispatch({ type: "requeue", ids: [id] });
    setRunning(true);
  }, []);

  /** Re-runs every finished or failed file (e.g. after changing options). */
  const reprocessAll = useCallback(() => {
    controllers.current.forEach((controller) => controller.abort());
    controllers.current.clear();
    dispatch({ type: "requeue", ids: items.map((item) => item.id) });
  }, [items]);

  /** Starts processing the queued files (only needed with `autoStart: false`). */
  const start = useCallback(() => setRunning(true), []);

  const isBusy = items.some((item) => item.status === "processing") || (running && items.some((item) => item.status === "queued"));
  const pending = items.filter((item) => item.status === "queued").length;

  return { items, add, cancel, remove, clear, retry, reprocessAll, start, isBusy, pending };
}

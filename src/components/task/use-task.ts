"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toErrorCode, type ErrorCode } from "@/lib/errors";

export interface TaskContext {
  signal: AbortSignal;
  onProgress: (progress: number) => void;
}

export type TaskState<T> =
  | { status: "idle" }
  | { status: "running"; progress: number }
  | { status: "done"; result: T }
  | { status: "error"; error: ErrorCode };

/**
 * One cancellable job with progress (merge these PDFs, convert this file…).
 * Starting a new run cancels the previous one.
 */
export function useTask<T>() {
  const [state, setState] = useState<TaskState<T>>({ status: "idle" });
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const run = useCallback(async (job: (context: TaskContext) => Promise<T>) => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setState({ status: "running", progress: 0 });
    let last = 0;
    try {
      const result = await job({
        signal: current.signal,
        onProgress: (progress) => {
          if (current.signal.aborted || (progress - last < 0.01 && progress < 1)) return;
          last = progress;
          setState({ status: "running", progress });
        },
      });
      if (!current.signal.aborted) setState({ status: "done", result });
    } catch (error) {
      if (current.signal.aborted) return;
      if (process.env.NODE_ENV !== "production") console.error(error);
      setState({ status: "error", error: toErrorCode(error) });
    }
  }, []);

  const cancel = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    setState({ status: "error", error: "canceled" });
  }, []);

  const reset = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    setState({ status: "idle" });
  }, []);

  return { state, run, cancel, reset, busy: state.status === "running" };
}

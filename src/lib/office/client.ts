"use client";

import { ERROR_CODES, PliegoError, type ErrorCode } from "@/lib/errors";

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new PliegoError("canceled"));
    });
  });

interface Attempt {
  status: number;
  body: Blob | null;
  code: ErrorCode | null;
}

/** One upload with real upload progress (fetch can't report it). */
function upload(file: File, signal: AbortSignal, onUpload: (fraction: number) => void): Promise<Attempt> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/office-to-pdf");
    xhr.responseType = "blob";
    xhr.upload.onprogress = (event) => event.lengthComputable && onUpload(event.loaded / event.total);
    xhr.onload = async () => {
      if (xhr.status === 200) return resolve({ status: 200, body: xhr.response as Blob, code: null });
      let code: ErrorCode | null = null;
      try {
        const json = JSON.parse(await (xhr.response as Blob).text()) as { error?: string };
        if (json.error && (ERROR_CODES as readonly string[]).includes(json.error)) code = json.error as ErrorCode;
      } catch {
        // Not JSON (e.g. a platform error page).
      }
      resolve({ status: xhr.status, body: null, code });
    };
    xhr.onerror = () => resolve({ status: 0, body: null, code: null });
    signal.addEventListener("abort", () => {
      xhr.abort();
      reject(new PliegoError("canceled"));
    });
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}

/**
 * Sends the document to /api/office-to-pdf. If the conversion server is asleep
 * (free hosting stops idle containers), it keeps retrying for about a minute while
 * `onWaking` tells the person why it is taking longer.
 */
export async function convertOfficeToPdf(
  file: File,
  options: { signal: AbortSignal; onProgress: (progress: number) => void; onWaking: (waking: boolean) => void },
): Promise<Blob> {
  const deadline = Date.now() + 75_000;
  let delay = 3_000;
  for (;;) {
    const attempt = await upload(file, options.signal, (fraction) => options.onProgress(fraction * 0.5));
    if (attempt.status === 200 && attempt.body) {
      options.onWaking(false);
      options.onProgress(1);
      return new Blob([attempt.body], { type: "application/pdf" });
    }
    // No answer, or the conversion server is still starting: wait and try again.
    const retryable = [0, 502, 503, 504].includes(attempt.status);
    if (!retryable || Date.now() >= deadline) {
      throw new PliegoError(attempt.code ?? (attempt.status === 413 ? "tooLarge" : attempt.status === 429 ? "serverBusy" : "serverUnavailable"));
    }
    options.onWaking(true);
    options.onProgress(0.5);
    await sleep(delay, options.signal);
    delay = Math.min(delay * 1.5, 10_000);
  }
}

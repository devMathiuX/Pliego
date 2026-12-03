/**
 * Error codes shown to people. Each code has a translated message under `errors.<code>`.
 * Workers throw `new Error(code)`, which survives being sent across the worker boundary.
 */
export const ERROR_CODES = [
  "tooLarge",
  "unsupportedType",
  "decodeFailed",
  "encodeFailed",
  "outOfMemory",
  "canceled",
  "pdfEncrypted",
  "wrongPassword",
  "parseFailed",
  "noAudio",
  "serverBusy",
  "serverUnavailable",
  "unknown",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export class PliegoError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(code);
    this.name = "PliegoError";
  }
}

/** Maps anything thrown (by our code, a WASM codec or the browser) to a user-facing error code. */
export function toErrorCode(error: unknown): ErrorCode {
  if (error instanceof PliegoError) return error.code;
  const message =
    error instanceof Error ? error.message : typeof error === "string" ? error : "";
  if ((ERROR_CODES as readonly string[]).includes(message)) return message as ErrorCode;
  if (error instanceof DOMException && error.name === "AbortError") return "canceled";
  if (/out of memory|allocation failed|RangeError: (Array buffer|WebAssembly\.Memory)/i.test(message)) {
    return "outOfMemory";
  }
  return "unknown";
}

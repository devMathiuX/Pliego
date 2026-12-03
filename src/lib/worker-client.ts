import { wrap, type Remote } from "comlink";

/**
 * Owns one Web Worker that is created on first use and terminated when it is
 * no longer needed, so idle tools do not keep WASM memory alive.
 *
 * `cancel()` terminates the worker immediately (the only reliable way to stop
 * a WASM codec mid-run); the next call creates a fresh one.
 */
export class WorkerHandle<T> {
  private worker: Worker | null = null;
  private remote: Remote<T> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly factory: () => Worker,
    private readonly idleMs = 30_000,
  ) {}

  get api(): Remote<T> {
    this.clearIdle();
    if (!this.remote) {
      this.worker = this.factory();
      this.remote = wrap<T>(this.worker);
    }
    return this.remote;
  }

  /** Terminates the worker after `idleMs` unless it is used again before then. */
  releaseLater(): void {
    this.clearIdle();
    this.idleTimer = setTimeout(() => this.terminate(), this.idleMs);
  }

  terminate(): void {
    this.clearIdle();
    this.worker?.terminate();
    this.worker = null;
    this.remote = null;
  }

  private clearIdle(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }
}

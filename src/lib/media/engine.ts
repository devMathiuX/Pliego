"use client";

import type { FFmpeg, FFFSType as FFFSTypeEnum } from "@ffmpeg/ffmpeg";
import { PliegoError } from "@/lib/errors";
import { VENDOR } from "@/lib/vendor";
import { PROBE_ARGS, parseDuration, parseProbe, parseTime, type MediaInfo } from "./commands";

/** True when the page has COOP/COEP headers, so the multi-thread ffmpeg core can run. */
export function canUseThreads(): boolean {
  return typeof window !== "undefined" && window.crossOriginIsolated === true && typeof SharedArrayBuffer !== "undefined";
}

let mountCounter = 0;

type Wrapper = { FFmpeg: typeof FFmpeg; FFFSType: typeof FFFSTypeEnum };

/**
 * The @ffmpeg/ffmpeg wrapper is imported from /vendor at runtime: the bundler can't handle
 * its `new Worker(new URL(variable, import.meta.url))`. Its worker then loads from /vendor too.
 */
function loadWrapper(): Promise<Wrapper> {
  return import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${window.location.origin}${VENDOR.ffmpeg}/index.js`) as Promise<Wrapper>;
}

/**
 * ffmpeg.wasm, loaded on first use from /vendor. Uses the multi-thread core where the page
 * is cross-origin isolated and the single-thread core everywhere else.
 * Input files are mounted (WORKERFS), not copied into WebAssembly memory.
 * Canceling terminates ffmpeg; the next job loads it again.
 */
export class MediaEngine {
  private instance: Promise<FFmpeg> | null = null;
  private onLine: ((line: string) => void) | null = null;

  private load(): Promise<FFmpeg> {
    this.instance ??= (async () => {
      const { FFmpeg } = await loadWrapper();
      const ffmpeg = new FFmpeg();
      ffmpeg.on("log", ({ message }) => this.onLine?.(message));
      const threads = canUseThreads();
      const base = threads ? VENDOR.ffmpegCoreMt : VENDOR.ffmpegCore;
      const origin = window.location.origin;
      await ffmpeg.load({
        coreURL: `${origin}${base}/ffmpeg-core.js`,
        wasmURL: `${origin}${base}/ffmpeg-core.wasm`,
        ...(threads ? { workerURL: `${origin}${base}/ffmpeg-core.worker.js` } : {}),
      });
      return ffmpeg;
    })();
    this.instance.catch(() => {
      this.instance = null;
    });
    return this.instance;
  }

  private async withInput<T>(file: File, signal: AbortSignal | undefined, task: (ffmpeg: FFmpeg, input: string) => Promise<T>): Promise<T> {
    if (signal?.aborted) throw new PliegoError("canceled");
    const abort = () => this.terminate();
    signal?.addEventListener("abort", abort, { once: true });
    const dir = `/in${mountCounter++}`;
    let ffmpeg: FFmpeg | null = null;
    try {
      ffmpeg = await this.load();
      const { FFFSType } = await loadWrapper();
      await ffmpeg.createDir(dir);
      await ffmpeg.mount(FFFSType.WORKERFS, { files: [file] }, dir);
      return await task(ffmpeg, `${dir}/${file.name}`);
    } catch (error) {
      if (signal?.aborted) throw new PliegoError("canceled");
      if (error instanceof PliegoError) throw error;
      const message = error instanceof Error ? error.message : String(error);
      throw new PliegoError(/memory|OOM|allocation/i.test(message) ? "outOfMemory" : "decodeFailed");
    } finally {
      signal?.removeEventListener("abort", abort);
      if (ffmpeg && !signal?.aborted) {
        await ffmpeg.unmount(dir).catch(() => {});
        await ffmpeg.deleteDir(dir).catch(() => {});
      }
    }
  }

  /** Runs an ffmpeg command and returns the output file. Progress comes from ffmpeg's own time stamps. */
  async run(
    file: File,
    command: (input: string, output: string) => string[],
    extension: string,
    options: { signal?: AbortSignal; onProgress?: (progress: number) => void; duration?: number } = {},
  ): Promise<Uint8Array> {
    return this.withInput(file, options.signal, async (ffmpeg, input) => {
      const output = `/out-${mountCounter++}.${extension}`;
      let duration = options.duration ?? null;
      const log: string[] = [];
      this.onLine = (line) => {
        log.push(line);
        if (log.length > 60) log.shift();
        duration ??= parseDuration(line);
        const time = parseTime(line);
        if (time !== null && duration) options.onProgress?.(Math.min(0.99, time / duration));
      };
      try {
        const code = await ffmpeg.exec(command(input, output));
        if (code !== 0) {
          if (process.env.NODE_ENV !== "production") console.error(log.join("\n"));
          throw new PliegoError(log.some((line) => /does not contain any stream|Output file #0 does not contain|matches no streams/i.test(line)) ? "noAudio" : "encodeFailed");
        }
        const data = await ffmpeg.readFile(output);
        await ffmpeg.deleteFile(output).catch(() => {});
        if (typeof data === "string" || data.length === 0) throw new PliegoError("encodeFailed");
        options.onProgress?.(1);
        return data;
      } finally {
        this.onLine = null;
      }
    });
  }

  async probe(file: File, signal?: AbortSignal): Promise<MediaInfo> {
    return this.withInput(file, signal, async (ffmpeg, input) => {
      const output = `/probe-${mountCounter++}.json`;
      await ffmpeg.ffprobe(PROBE_ARGS(input, output));
      const json = await ffmpeg.readFile(output, "utf8");
      await ffmpeg.deleteFile(output).catch(() => {});
      if (typeof json !== "string" || !json.trim()) throw new PliegoError("decodeFailed");
      return parseProbe(json);
    });
  }

  terminate(): void {
    const current = this.instance;
    this.instance = null;
    void current?.then((ffmpeg) => ffmpeg.terminate()).catch(() => {});
  }
}

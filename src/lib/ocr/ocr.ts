"use client";

import type { Worker as TesseractWorker } from "tesseract.js";
import { PliegoError } from "@/lib/errors";
import { VENDOR } from "@/lib/vendor";

export const OCR_LANGUAGES = ["spa", "eng"] as const;
export type OcrLanguage = (typeof OCR_LANGUAGES)[number];

type ImageInput = Blob | HTMLCanvasElement;

/**
 * Tesseract OCR (WebAssembly, in its own worker). The engine, its core and the
 * Spanish/English models are served from /vendor; nothing is sent anywhere.
 * One engine is kept while a batch runs and terminated when idle or canceled.
 */
export class OcrEngine {
  private worker: Promise<TesseractWorker> | null = null;
  private languages = "";
  private onProgress: ((progress: number) => void) | null = null;

  private async get(languages: OcrLanguage[]): Promise<TesseractWorker> {
    const key = [...languages].sort().join("+");
    if (this.worker && this.languages === key) return this.worker;
    await this.terminate();
    this.languages = key;
    this.worker = import("tesseract.js").then(({ createWorker, OEM }) =>
      createWorker(key, OEM.LSTM_ONLY, {
        workerPath: VENDOR.tesseractWorker,
        corePath: VENDOR.tesseractCore,
        langPath: VENDOR.tessdata,
        gzip: true,
        workerBlobURL: false,
        // Models are cached by the browser's HTTP cache; skip IndexedDB copies.
        cacheMethod: "none",
        logger: (message) => {
          if (message.status === "recognizing text") this.onProgress?.(message.progress);
        },
      }),
    );
    this.worker.catch(() => {
      this.worker = null;
    });
    return this.worker;
  }

  async recognize(image: ImageInput, languages: OcrLanguage[], onProgress?: (progress: number) => void, signal?: AbortSignal): Promise<string> {
    if (signal?.aborted) throw new PliegoError("canceled");
    const worker = await this.get(languages);
    const abort = () => void this.terminate();
    signal?.addEventListener("abort", abort, { once: true });
    this.onProgress = onProgress ?? null;
    try {
      const { data } = await worker.recognize(image);
      return data.text.trim();
    } catch (error) {
      if (signal?.aborted) throw new PliegoError("canceled");
      throw error instanceof PliegoError ? error : new PliegoError("decodeFailed");
    } finally {
      this.onProgress = null;
      signal?.removeEventListener("abort", abort);
    }
  }

  async terminate(): Promise<void> {
    const current = this.worker;
    this.worker = null;
    this.languages = "";
    if (current) await current.then((worker) => worker.terminate()).catch(() => {});
  }
}

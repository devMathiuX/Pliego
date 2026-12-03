/// <reference lib="webworker" />
import { expose, transfer } from "comlink";
import { PliegoError } from "@/lib/errors";

export interface BackgroundOptions {
  /** Absolute URL of the model and ONNX runtime files (/vendor/background-removal-…/). */
  publicPath: string;
  /** null keeps the background transparent (PNG); otherwise "#rrggbb" and JPEG. */
  background: string | null;
}

/**
 * Background removal (IMG.LY, AGPL-3.0) with the ISNet model running in ONNX Runtime
 * (WebAssembly). Everything happens inside this worker; the page stays responsive.
 */
const api = {
  async remove(image: Blob, options: BackgroundOptions, onProgress: (progress: number) => void): Promise<Uint8Array> {
    const { removeBackground } = await import("@imgly/background-removal");
    let cutout: Blob;
    try {
      cutout = await removeBackground(image, {
        publicPath: options.publicPath,
        model: "small",
        proxyToWorker: false,
        output: { format: "image/png" },
        progress: (key, current, total) => {
          // Downloading the model is most of the wait the first time.
          if (key.startsWith("fetch:") && total > 0) onProgress((current / total) * 0.6);
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new PliegoError(/memory|allocation/i.test(message) ? "outOfMemory" : "decodeFailed");
    }
    onProgress(0.9);

    let output: Blob = cutout;
    if (options.background) {
      const bitmap = await createImageBitmap(cutout);
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d");
      if (!context) throw new PliegoError("outOfMemory");
      context.fillStyle = options.background;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
      output = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.92 });
    }
    const bytes = new Uint8Array(await output.arrayBuffer());
    onProgress(1);
    return transfer(bytes, [bytes.buffer]);
  },
};

export type BackgroundWorkerApi = typeof api;
expose(api);

/**
 * Single-threaded entry points for the AVIF encoder and OxiPNG.
 *
 * jSquash's default entry points also reference their multi-threaded builds, which spawn
 * nested workers from `new URL(..., import.meta.url)` and make Turbopack's production build hang.
 * Multi-threading needs cross-origin isolation (COOP/COEP), which this tool doesn't enable,
 * so jSquash would pick the single-threaded build anyway. Importing it directly keeps the
 * multi-threaded code out of the bundle.
 */
import { defaultOptions as avifDefaults, type EncodeOptions as AvifOptions } from "@jsquash/avif/meta.js";
import { initEmscriptenModule } from "@jsquash/avif/utils.js";
import type { AVIFModule } from "@jsquash/avif/codec/enc/avif_enc.js";

let avifModule: Promise<AVIFModule> | undefined;

export async function encodeAvif(image: ImageData, options: Partial<AvifOptions>): Promise<ArrayBuffer> {
  avifModule ??= import("@jsquash/avif/codec/enc/avif_enc.js").then((factory) =>
    initEmscriptenModule(factory.default),
  );
  const avif = await avifModule;
  const output = avif.encode(new Uint8Array(image.data.buffer), image.width, image.height, {
    ...avifDefaults,
    ...options,
  });
  if (!output) throw new Error("encodeFailed");
  return output.buffer as ArrayBuffer;
}

type OxipngModule = typeof import("@jsquash/oxipng/codec/pkg/squoosh_oxipng.js");
let oxipngModule: Promise<OxipngModule> | undefined;

/** Lossless PNG optimization of raw pixels. `level` goes from 0 (fast) to 6 (smallest). */
export async function optimisePng(image: ImageData, level: number): Promise<ArrayBuffer> {
  oxipngModule ??= import("@jsquash/oxipng/codec/pkg/squoosh_oxipng.js").then(async (oxipng) => {
    await oxipng.default();
    return oxipng;
  });
  const oxipng = await oxipngModule;
  return oxipng.optimise_raw(image.data, image.width, image.height, level, false, true).buffer as ArrayBuffer;
}

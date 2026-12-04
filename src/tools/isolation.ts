/**
 * Tools that use ffmpeg.wasm. Their pages get COOP/COEP headers (see next.config.ts), so
 * the browser allows SharedArrayBuffer and ffmpeg can use several threads. No other page
 * is isolated. Kept apart from the registry so next.config.ts can import it.
 * `registry.test.ts` checks that it matches the tools marked `isolated` in the registry.
 */
export const ISOLATED_SLUGS = {
  es: ["convertir-video", "convertir-audio", "comprimir-video", "video-a-gif", "extraer-audio", "metadatos-video", "recortar-video"],
  en: ["convert-video", "convert-audio", "compress-video", "video-to-gif", "extract-audio", "video-metadata", "trim-video"],
} as const;

export const ISOLATED_PATHS: string[] = Object.entries(ISOLATED_SLUGS).flatMap(([locale, slugs]) =>
  slugs.map((slug) => `/${locale}/${slug}`),
);

/** Cross-origin isolation only applies on a full page load, so links to these pages skip client-side navigation. */
export function isIsolatedPath(pathname: string): boolean {
  return ISOLATED_PATHS.includes(pathname.replace(/\/$/, ""));
}

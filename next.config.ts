import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { ISOLATED_PATHS } from "./src/tools/isolation";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  /**
   * Security headers for every route.
   *
   * Cross-origin isolation (COOP/COEP), which ffmpeg.wasm needs for multi-threading,
   * is NOT set globally: only the pages of tools that use ffmpeg get it. Elsewhere it would
   * block nothing today, but it would get in the way of any future cross-origin embed.
   */
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
      {
        // Always revalidate the service worker so updates reach people quickly.
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
      ...ISOLATED_PATHS.map((source) => ({
        source,
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
        ],
      })),
      {
        // ffmpeg's own workers run inside those isolated pages, so their scripts must opt in
        // to the same embedder policy or the browser refuses to start them.
        source: "/vendor/:dir(ffmpeg-[^/]+)/:file*",
        headers: [
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);

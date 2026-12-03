import type { MetadataRoute } from "next";

/** Installable PWA. "/" redirects to the visitor's language. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pliego",
    short_name: "Pliego",
    description:
      "Convertí, comprimí y editá archivos sin subirlos. Convert, compress and edit files without uploading them.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FAFAF9",
    theme_color: "#10B981",
    categories: ["productivity", "utilities"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

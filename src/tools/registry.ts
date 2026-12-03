import {
  Combine,
  FileImage,
  FileJson,
  Fingerprint,
  ImageDown,
  Info,
  Minimize2,
  QrCode,
  Scaling,
  Scissors,
  Sparkles,
  Video,
} from "lucide-react";
import type { Locale } from "@/i18n/routing";
import { ACCEPT as IMAGE_COMPRESS_ACCEPT } from "./image-compress/codecs";
import type { AvailableTool, ToolCategory, ToolDefinition } from "./types";

/**
 * Central list of tools. The home page, the search, the tool routes and the sitemap
 * are all generated from here.
 *
 * To add a tool: create `src/tools/<id>/` with a `ui.tsx` (default export), add an entry
 * below and add its texts under `tools.<id>` in both `src/messages/es.json` and `en.json`.
 */
export const TOOLS = [
  {
    id: "image-compress",
    status: "available",
    slug: { es: "comprimir-imagen", en: "compress-image" },
    category: "compress",
    icon: ImageDown,
    fileKind: "image",
    accept: IMAGE_COMPRESS_ACCEPT,
    load: () => import("./image-compress/ui"),
  },
  // ---- Roadmap (phases 2–4) ----
  { id: "image-convert", status: "soon", slug: { es: "convertir-imagen", en: "convert-image" }, category: "convert", icon: FileImage },
  { id: "data-convert", status: "soon", slug: { es: "convertir-datos", en: "convert-data" }, category: "convert", icon: FileJson },
  { id: "pdf-compress", status: "soon", slug: { es: "comprimir-pdf", en: "compress-pdf" }, category: "compress", icon: Minimize2 },
  { id: "video-compress", status: "soon", slug: { es: "comprimir-video", en: "compress-video" }, category: "compress", icon: Video },
  { id: "pdf-merge", status: "soon", slug: { es: "unir-pdf", en: "merge-pdf" }, category: "pdf", icon: Combine },
  { id: "pdf-split", status: "soon", slug: { es: "dividir-pdf", en: "split-pdf" }, category: "pdf", icon: Scissors },
  { id: "image-resize", status: "soon", slug: { es: "redimensionar-imagen", en: "resize-image" }, category: "image", icon: Scaling },
  { id: "background-remove", status: "soon", slug: { es: "quitar-fondo", en: "remove-background" }, category: "image", icon: Sparkles },
  { id: "metadata-view", status: "soon", slug: { es: "ver-metadatos", en: "view-metadata" }, category: "metadata", icon: Info },
  { id: "ai-origin", status: "soon", slug: { es: "detector-ia", en: "ai-image-checker" }, category: "metadata", icon: Fingerprint },
  { id: "qr-generator", status: "soon", slug: { es: "generador-qr", en: "qr-generator" }, category: "extras", icon: QrCode },
] as const satisfies readonly ToolDefinition[];

export type ToolId = (typeof TOOLS)[number]["id"];
export type AvailableToolId = Extract<(typeof TOOLS)[number], { status: "available" }>["id"];

export function isAvailable(tool: ToolDefinition): tool is AvailableTool {
  return tool.status === "available";
}

const allTools: readonly ToolDefinition[] = TOOLS;
export const availableTools: readonly AvailableTool[] = allTools.filter(isAvailable);

export function getToolBySlug(locale: Locale, slug: string): AvailableTool | undefined {
  return availableTools.find((tool) => tool.slug[locale] === slug);
}

export function getToolsByCategory(category: ToolCategory): readonly ToolDefinition[] {
  return allTools.filter((tool) => tool.category === category);
}

/** Path of a tool page, e.g. toolPath(tool, "es") → "/es/comprimir-imagen". */
export function toolPath(tool: ToolDefinition, locale: Locale): string {
  return `/${locale}/${tool.slug[locale]}`;
}

/**
 * Translates a pathname to another locale, mapping tool slugs:
 * "/es/comprimir-imagen" → "/en/compress-image". Unknown paths keep their rest segment.
 */
export function localizePath(pathname: string, target: Locale): string {
  const [, current, ...rest] = pathname.split("/");
  const restPath = rest.join("/");
  if (current && rest.length === 1) {
    const tool = allTools.find((t) => (t.slug as Record<string, string>)[current] === rest[0]);
    if (tool) return `/${target}/${tool.slug[target]}`;
  }
  return restPath ? `/${target}/${restPath}` : `/${target}`;
}

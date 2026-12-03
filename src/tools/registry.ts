import {
  Combine,
  Crop,
  Droplets,
  Eraser,
  FileImage,
  FileJson,
  Fingerprint,
  ImageDown,
  Info,
  Minimize2,
  PenLine,
  QrCode,
  Scaling,
  Scissors,
  Sparkles,
  Video,
} from "lucide-react";
import type { Locale } from "@/i18n/routing";
import { ALL_IMAGES_ACCEPT, RASTER_ACCEPT } from "@/lib/image/formats";
import type { AvailableTool, ToolCategory, ToolDefinition } from "./types";

const loadConvert = () => import("./image-convert/ui");

/** "JPG to PNG"-style landing pages: same converter, fixed output, own URL and texts. */
const convertPage = (
  id: string,
  slug: Record<Locale, string>,
  to: string,
  accept = ALL_IMAGES_ACCEPT,
) =>
  ({
    id,
    status: "available",
    slug,
    category: "convert",
    icon: FileImage,
    fileKind: "image",
    accept,
    preset: { to },
    contentFrom: "image-convert",
    listed: false,
    load: loadConvert,
  }) as const;

/**
 * Central list of tools. The home page, the search, the tool routes and the sitemap
 * are all generated from here.
 *
 * To add a tool: create `src/tools/<id>/` with a `ui.tsx` (default export), add an entry
 * below and add its texts under `tools.<id>` in both `src/messages/es.json` and `en.json`.
 */
export const TOOLS = [
  // ---- Convert ----
  {
    id: "image-convert",
    status: "available",
    slug: { es: "convertir-imagen", en: "convert-image" },
    category: "convert",
    icon: FileImage,
    fileKind: "image",
    accept: ALL_IMAGES_ACCEPT,
    load: loadConvert,
  },
  convertPage("jpg-to-png", { es: "jpg-a-png", en: "jpg-to-png" }, "png"),
  convertPage("png-to-jpg", { es: "png-a-jpg", en: "png-to-jpg" }, "jpeg"),
  convertPage("heic-to-jpg", { es: "heic-a-jpg", en: "heic-to-jpg" }, "jpeg"),
  convertPage("webp-to-jpg", { es: "webp-a-jpg", en: "webp-to-jpg" }, "jpeg"),
  convertPage("png-to-webp", { es: "png-a-webp", en: "png-to-webp" }, "webp"),
  convertPage("svg-to-png", { es: "svg-a-png", en: "svg-to-png" }, "png"),
  {
    ...convertPage("favicon-generator", { es: "generar-favicon", en: "favicon-generator" }, "ico"),
    category: "extras",
    listed: true,
  },
  { id: "data-convert", status: "soon", slug: { es: "convertir-datos", en: "convert-data" }, category: "convert", icon: FileJson },

  // ---- Compress ----
  {
    id: "image-compress",
    status: "available",
    slug: { es: "comprimir-imagen", en: "compress-image" },
    category: "compress",
    icon: ImageDown,
    fileKind: "image",
    accept: RASTER_ACCEPT,
    load: () => import("./image-compress/ui"),
  },
  { id: "pdf-compress", status: "soon", slug: { es: "comprimir-pdf", en: "compress-pdf" }, category: "compress", icon: Minimize2 },
  { id: "video-compress", status: "soon", slug: { es: "comprimir-video", en: "compress-video" }, category: "compress", icon: Video },

  // ---- PDF ----
  { id: "pdf-merge", status: "soon", slug: { es: "unir-pdf", en: "merge-pdf" }, category: "pdf", icon: Combine },
  { id: "pdf-split", status: "soon", slug: { es: "dividir-pdf", en: "split-pdf" }, category: "pdf", icon: Scissors },

  // ---- Image ----
  {
    id: "image-resize",
    status: "available",
    slug: { es: "redimensionar-imagen", en: "resize-image" },
    category: "image",
    icon: Scaling,
    fileKind: "image",
    accept: RASTER_ACCEPT,
    load: () => import("./image-resize/ui"),
  },
  {
    id: "image-crop",
    status: "available",
    slug: { es: "recortar-imagen", en: "crop-image" },
    category: "image",
    icon: Crop,
    fileKind: "image",
    accept: RASTER_ACCEPT,
    load: () => import("./image-crop/ui"),
  },
  {
    id: "image-watermark",
    status: "available",
    slug: { es: "marca-de-agua-imagen", en: "watermark-image" },
    category: "image",
    icon: Droplets,
    fileKind: "image",
    accept: RASTER_ACCEPT,
    load: () => import("./image-watermark/ui"),
  },
  { id: "background-remove", status: "soon", slug: { es: "quitar-fondo", en: "remove-background" }, category: "image", icon: Sparkles },

  // ---- Metadata ----
  {
    id: "metadata-view",
    status: "available",
    slug: { es: "ver-metadatos", en: "view-metadata" },
    category: "metadata",
    icon: Info,
    fileKind: "image",
    accept: RASTER_ACCEPT,
    load: () => import("./metadata-view/ui"),
  },
  {
    id: "metadata-remove",
    status: "available",
    slug: { es: "borrar-metadatos", en: "remove-metadata" },
    category: "metadata",
    icon: Eraser,
    fileKind: "image",
    accept: RASTER_ACCEPT,
    load: () => import("./metadata-remove/ui"),
  },
  {
    id: "metadata-edit",
    status: "available",
    slug: { es: "editar-metadatos", en: "edit-metadata" },
    category: "metadata",
    icon: PenLine,
    fileKind: "image",
    accept: "image/jpeg,image/png,.jpg,.jpeg,.png",
    load: () => import("./metadata-edit/ui"),
  },
  {
    id: "ai-origin",
    status: "available",
    slug: { es: "detector-ia", en: "ai-image-checker" },
    category: "metadata",
    icon: Fingerprint,
    fileKind: "video",
    accept: "image/*,video/mp4",
    load: () => import("./ai-origin/ui"),
  },

  // ---- Extras ----
  {
    id: "qr-generator",
    status: "available",
    slug: { es: "generador-qr", en: "qr-generator" },
    category: "extras",
    icon: QrCode,
    fileKind: "image",
    accept: "",
    load: () => import("./qr-generator/ui"),
  },
] as const satisfies readonly ToolDefinition[];

export type ToolId = (typeof TOOLS)[number]["id"];

export function isAvailable(tool: ToolDefinition): tool is AvailableTool {
  return tool.status === "available";
}

const allTools: readonly ToolDefinition[] = TOOLS;
export const availableTools: readonly AvailableTool[] = allTools.filter(isAvailable);

export function getToolById(id: string): ToolDefinition | undefined {
  return allTools.find((tool) => tool.id === id);
}

export function getToolBySlug(locale: Locale, slug: string): AvailableTool | undefined {
  return availableTools.find((tool) => tool.slug[locale] === slug);
}

/** Tools shown on the home grid for a category (landing pages with `listed: false` are hidden). */
export function getToolsByCategory(category: ToolCategory, includeUnlisted = false): readonly ToolDefinition[] {
  return allTools.filter(
    (tool) => tool.category === category && (includeUnlisted || !isAvailable(tool) || tool.listed !== false),
  );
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

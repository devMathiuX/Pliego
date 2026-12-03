import {
  Combine,
  Crop,
  FileArchive,
  FileText,
  FileOutput,
  Images,
  LayoutGrid,
  Lock,
  LockOpen,
  PackageOpen,
  RotateCw,
  ScanText,
  Sheet,
  Stamp,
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
  ScissorsLineDashed,
  Sparkles,
  Video,
  AudioLines,
  Clapperboard,
  FileAudio,
  FileVideo,
  Film,
  Presentation,
} from "lucide-react";
import type { Locale } from "@/i18n/routing";
import { PAGES } from "@/lib/pages";
import { DATA_ACCEPT } from "@/lib/data/accept";
import { AUDIO_ACCEPT, VIDEO_ACCEPT } from "@/lib/media/accept";
import { OFFICE_ACCEPT } from "@/lib/office/formats";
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

const PDF = "application/pdf,.pdf";
const loadPdfToImages = () => import("./pdf-to-images/ui");
const loadData = () => import("./data-convert/ui");

/** "CSV to JSON"-style landing pages for the data converter. */
const dataPage = (id: string, slug: Record<Locale, string>, to: string) =>
  ({
    id,
    status: "available",
    slug,
    category: "data",
    icon: FileJson,
    fileKind: "data",
    accept: DATA_ACCEPT,
    preset: { to },
    contentFrom: "data-convert",
    listed: false,
    load: loadData,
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
  {
    id: "images-to-pdf",
    status: "available",
    slug: { es: "imagenes-a-pdf", en: "images-to-pdf" },
    category: "convert",
    icon: Images,
    fileKind: "image",
    accept: "image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif",
    load: () => import("./images-to-pdf/ui"),
  },
  {
    id: "pdf-to-images",
    status: "available",
    slug: { es: "pdf-a-imagenes", en: "pdf-to-images" },
    category: "convert",
    icon: FileOutput,
    fileKind: "pdf",
    accept: PDF,
    load: loadPdfToImages,
  },
  {
    id: "pdf-to-jpg",
    status: "available",
    slug: { es: "pdf-a-jpg", en: "pdf-to-jpg" },
    category: "convert",
    icon: FileOutput,
    fileKind: "pdf",
    accept: PDF,
    preset: { to: "jpeg" },
    contentFrom: "pdf-to-images",
    listed: false,
    load: loadPdfToImages,
  },
  {
    id: "pdf-to-png",
    status: "available",
    slug: { es: "pdf-a-png", en: "pdf-to-png" },
    category: "convert",
    icon: FileOutput,
    fileKind: "pdf",
    accept: PDF,
    preset: { to: "png" },
    contentFrom: "pdf-to-images",
    listed: false,
    load: loadPdfToImages,
  },
  {
    id: "pdf-to-text",
    status: "available",
    slug: { es: "pdf-a-texto", en: "pdf-to-text" },
    category: "convert",
    icon: FileText,
    fileKind: "pdf",
    accept: PDF,
    load: () => import("./pdf-to-text/ui"),
  },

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
  {
    id: "pdf-compress",
    status: "available",
    slug: { es: "comprimir-pdf", en: "compress-pdf" },
    category: "compress",
    icon: Minimize2,
    fileKind: "pdf",
    accept: PDF,
    load: () => import("./pdf-compress/ui"),
  },
  {
    id: "video-compress",
    status: "available",
    slug: { es: "comprimir-video", en: "compress-video" },
    category: "compress",
    icon: Video,
    fileKind: "video",
    accept: VIDEO_ACCEPT,
    isolated: true,
    load: () => import("./video-compress/ui"),
  },

  // ---- PDF ----
  {
    id: "pdf-merge",
    status: "available",
    slug: { es: "unir-pdf", en: "merge-pdf" },
    category: "pdf",
    icon: Combine,
    fileKind: "pdf",
    accept: PDF,
    load: () => import("./pdf-merge/ui"),
  },
  {
    id: "pdf-split",
    status: "available",
    slug: { es: "dividir-pdf", en: "split-pdf" },
    category: "pdf",
    icon: Scissors,
    fileKind: "pdf",
    accept: PDF,
    load: () => import("./pdf-split/ui"),
  },
  {
    id: "pdf-organize",
    status: "available",
    slug: { es: "ordenar-pdf", en: "organize-pdf" },
    category: "pdf",
    icon: LayoutGrid,
    fileKind: "pdf",
    accept: PDF,
    load: () => import("./pdf-organize/ui"),
  },
  {
    id: "pdf-rotate",
    status: "available",
    slug: { es: "rotar-pdf", en: "rotate-pdf" },
    category: "pdf",
    icon: RotateCw,
    fileKind: "pdf",
    accept: PDF,
    preset: { mode: "rotate" },
    load: () => import("./pdf-organize/ui"),
  },
  {
    id: "pdf-protect",
    status: "available",
    slug: { es: "proteger-pdf", en: "protect-pdf" },
    category: "pdf",
    icon: Lock,
    fileKind: "pdf",
    accept: PDF,
    load: () => import("./pdf-protect/ui"),
  },
  {
    id: "pdf-unlock",
    status: "available",
    slug: { es: "desbloquear-pdf", en: "unlock-pdf" },
    category: "pdf",
    icon: LockOpen,
    fileKind: "pdf",
    accept: PDF,
    load: () => import("./pdf-unlock/ui"),
  },
  {
    id: "pdf-watermark",
    status: "available",
    slug: { es: "marca-de-agua-pdf", en: "watermark-pdf" },
    category: "pdf",
    icon: Stamp,
    fileKind: "pdf",
    accept: PDF,
    load: () => import("./pdf-watermark/ui"),
  },
  {
    id: "ocr",
    status: "available",
    slug: { es: "ocr", en: "ocr" },
    category: "pdf",
    icon: ScanText,
    fileKind: "pdf",
    accept: "application/pdf,.pdf,image/jpeg,image/png,image/webp,image/bmp,image/gif,.jpg,.jpeg,.png,.webp,.bmp,.gif",
    load: () => import("./ocr/ui"),
  },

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
  {
    id: "background-remove",
    badge: "ai",
    status: "available",
    slug: { es: "quitar-fondo", en: "remove-background" },
    category: "image",
    icon: Sparkles,
    fileKind: "image",
    accept: RASTER_ACCEPT,
    load: () => import("./background-remove/ui"),
  },

  // ---- Audio & video ----
  {
    id: "video-convert",
    status: "available",
    slug: { es: "convertir-video", en: "convert-video" },
    category: "media",
    icon: FileVideo,
    fileKind: "video",
    accept: VIDEO_ACCEPT,
    isolated: true,
    load: () => import("./video-convert/ui"),
  },
  {
    id: "audio-convert",
    status: "available",
    slug: { es: "convertir-audio", en: "convert-audio" },
    category: "media",
    icon: FileAudio,
    fileKind: "audio",
    accept: AUDIO_ACCEPT,
    isolated: true,
    load: () => import("./audio-convert/ui"),
  },
  {
    id: "video-trim",
    badge: "new",
    status: "available",
    slug: { es: "recortar-video", en: "trim-video" },
    category: "media",
    icon: ScissorsLineDashed,
    fileKind: "video",
    accept: VIDEO_ACCEPT,
    isolated: true,
    load: () => import("./video-trim/ui"),
  },
  {
    id: "video-to-gif",
    status: "available",
    slug: { es: "video-a-gif", en: "video-to-gif" },
    category: "media",
    icon: Film,
    fileKind: "video",
    accept: VIDEO_ACCEPT,
    isolated: true,
    load: () => import("./video-to-gif/ui"),
  },
  {
    id: "extract-audio",
    status: "available",
    slug: { es: "extraer-audio", en: "extract-audio" },
    category: "media",
    icon: AudioLines,
    fileKind: "video",
    accept: VIDEO_ACCEPT,
    isolated: true,
    load: () => import("./extract-audio/ui"),
  },
  {
    id: "media-metadata",
    status: "available",
    slug: { es: "metadatos-video", en: "video-metadata" },
    category: "metadata",
    icon: Clapperboard,
    fileKind: "video",
    accept: `${VIDEO_ACCEPT},${AUDIO_ACCEPT}`,
    isolated: true,
    load: () => import("./media-metadata/ui"),
  },

  {
    id: "office-to-pdf",
    badge: "beta",
    status: "available",
    slug: { es: "office-a-pdf", en: "office-to-pdf" },
    category: "pdf",
    icon: Presentation,
    fileKind: "office",
    accept: OFFICE_ACCEPT,
    usesServer: true,
    load: () => import("./office-to-pdf/ui"),
  },

  // ---- Data & files ----
  {
    id: "data-convert",
    status: "available",
    slug: { es: "convertir-datos", en: "convert-data" },
    category: "data",
    icon: Sheet,
    fileKind: "data",
    accept: DATA_ACCEPT,
    load: loadData,
  },
  dataPage("csv-to-json", { es: "csv-a-json", en: "csv-to-json" }, "json"),
  dataPage("json-to-csv", { es: "json-a-csv", en: "json-to-csv" }, "csv"),
  dataPage("excel-to-csv", { es: "excel-a-csv", en: "excel-to-csv" }, "csv"),
  dataPage("csv-to-excel", { es: "csv-a-excel", en: "csv-to-excel" }, "xlsx"),
  {
    id: "zip-create",
    status: "available",
    slug: { es: "crear-zip", en: "create-zip" },
    category: "data",
    icon: FileArchive,
    fileKind: "archive",
    accept: "",
    load: () => import("./zip-create/ui"),
  },
  {
    id: "zip-extract",
    status: "available",
    slug: { es: "extraer-zip", en: "extract-zip" },
    category: "data",
    icon: PackageOpen,
    fileKind: "archive",
    accept: "application/zip,.zip",
    load: () => import("./zip-extract/ui"),
  },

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
    badge: "new",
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

/** Tools highlighted at the top of the home page when no search or filter is active. */
export const FEATURED_TOOL_IDS = ["pdf-merge", "image-compress", "background-remove", "images-to-pdf"] as const;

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
 * "/es/comprimir-imagen" → "/en/compress-image" (info pages too). Unknown paths keep their rest segment.
 */
export function localizePath(pathname: string, target: Locale): string {
  const [, current, ...rest] = pathname.split("/");
  const restPath = rest.join("/");
  if (current && rest.length === 1) {
    const match = [...allTools, ...PAGES].find((t) => (t.slug as Record<string, string>)[current] === rest[0]);
    if (match) return `/${target}/${match.slug[target]}`;
  }
  return restPath ? `/${target}/${restPath}` : `/${target}`;
}

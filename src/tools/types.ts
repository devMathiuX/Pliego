import type { ComponentType } from "react";
import type { LucideIcon } from "lucide-react";
import type { Locale } from "@/i18n/routing";
import type { FileKind } from "@/lib/limits";

/** Home page sections, in display order. */
export const CATEGORIES = ["convert", "compress", "pdf", "image", "media", "data", "metadata", "extras"] as const;
export type ToolCategory = (typeof CATEGORIES)[number];

export const TOOL_BADGES = ["new", "ai", "beta"] as const;
export type ToolBadge = (typeof TOOL_BADGES)[number];

interface ToolBase {
  /** Stable id. Also the key of the tool's texts in `messages/*.json` (`tools.<id>`). */
  id: string;
  /** URL slug for each locale: /es/<slug.es>, /en/<slug.en>. */
  slug: Record<Locale, string>;
  category: ToolCategory;
  icon: LucideIcon;
  /** Small label on the home card ("New", "AI", "Beta"), for tools worth pointing out. */
  badge?: ToolBadge;
}

/** Props every tool UI receives. */
export interface ToolProps {
  /** Fixed options for SEO landing pages, e.g. { from: "jpeg", to: "png" } for "JPG to PNG". */
  preset?: Record<string, string>;
}

/** A tool that is built and has its own page. */
export interface AvailableTool extends ToolBase {
  status: "available";
  /** Passed to the UI as `preset`. */
  preset?: Record<string, string>;
  /**
   * Landing pages that reuse another tool's "How it works" and FAQ texts
   * (they only need their own name, short text, meta texts and intro).
   */
  contentFrom?: string;
  /** false hides the tool from the home grid (it still appears in search and the sitemap). */
  listed?: boolean;
  /** Which size limit applies (see lib/limits.ts). */
  fileKind: FileKind;
  /** Value for the file input's `accept` attribute. */
  accept: string;
  /** Lazily loads the tool's UI, so each tool's code (and WASM) is only downloaded on its page. */
  load: () => Promise<{ default: ComponentType<ToolProps> }>;
  /** Uses ffmpeg.wasm: its page is cross-origin isolated (listed in tools/isolation.ts). */
  isolated?: boolean;
  /** True if the tool uploads files to a server (shows a warning instead of the privacy badge). */
  usesServer?: boolean;
}

/** A tool on the roadmap: listed on the home page as "coming soon", without a page. */
export interface PlannedTool extends ToolBase {
  status: "soon";
}

export type ToolDefinition = AvailableTool | PlannedTool;

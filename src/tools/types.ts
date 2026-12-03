import type { ComponentType } from "react";
import type { LucideIcon } from "lucide-react";
import type { Locale } from "@/i18n/routing";
import type { FileKind } from "@/lib/limits";

/** Home page sections, in display order. */
export const CATEGORIES = ["convert", "compress", "pdf", "image", "metadata", "extras"] as const;
export type ToolCategory = (typeof CATEGORIES)[number];

interface ToolBase {
  /** Stable id. Also the key of the tool's texts in `messages/*.json` (`tools.<id>`). */
  id: string;
  /** URL slug for each locale: /es/<slug.es>, /en/<slug.en>. */
  slug: Record<Locale, string>;
  category: ToolCategory;
  icon: LucideIcon;
}

/** A tool that is built and has its own page. */
export interface AvailableTool extends ToolBase {
  status: "available";
  /** Which size limit applies (see lib/limits.ts). */
  fileKind: FileKind;
  /** Value for the file input's `accept` attribute. */
  accept: string;
  /** Lazily loads the tool's UI, so each tool's code (and WASM) is only downloaded on its page. */
  load: () => Promise<{ default: ComponentType }>;
  /** True if the tool uploads files to a server (shows a warning instead of the privacy badge). */
  usesServer?: boolean;
}

/** A tool on the roadmap: listed on the home page as "coming soon", without a page. */
export interface PlannedTool extends ToolBase {
  status: "soon";
}

export type ToolDefinition = AvailableTool | PlannedTool;

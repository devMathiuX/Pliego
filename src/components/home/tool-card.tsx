"use client";

import type { CSSProperties } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { isIsolatedPath } from "@/tools/isolation";
import type { ToolBadge, ToolCategory, ToolDefinition } from "@/tools/types";

/**
 * CSS variables for a category's colors (defined in globals.css), so children can use
 * `text-(--cat)`, `bg-(--cat-bg)`, `border-(--cat)` and `text-(--cat-text)`.
 */
export const categoryStyle = (category: ToolCategory) =>
  ({
    "--cat": `var(--cat-${category})`,
    "--cat-bg": `var(--cat-${category}-bg)`,
    "--cat-text": `var(--cat-${category}-text)`,
  }) as CSSProperties;

const BADGE_CLASS: Record<ToolBadge, string> = {
  new: "bg-(--cat-compress-bg) text-(--cat-compress-text)",
  ai: "bg-(--cat-image-bg) text-(--cat-image-text)",
  beta: "bg-(--cat-media-bg) text-(--cat-media-text)",
};

/** One tool on the home grid: colored icon box, name and a two-line description. */
export function ToolCard({ tool }: { tool: ToolDefinition }) {
  const t = useTranslations();
  const locale = useLocale();
  const Icon = tool.icon;
  const available = tool.status === "available";

  const body = (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-(--cat-bg)">
          <Icon className="size-5 text-(--cat)" aria-hidden="true" />
        </span>
        {tool.badge && (
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] leading-4 font-semibold tracking-wide",
              BADGE_CLASS[tool.badge],
            )}
          >
            {t(`home.badges.${tool.badge}`)}
          </span>
        )}
        {!available && (
          <span className="rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground">
            {t("home.soon")}
          </span>
        )}
      </span>
      <span className="block font-semibold text-foreground">{t(`tools.${tool.id}.name`)}</span>
      <span className="-mt-2 line-clamp-2 text-sm text-muted-foreground">{t(`tools.${tool.id}.short`)}</span>
    </>
  );

  const className = cn(
    "flex h-full flex-col gap-3 rounded-xl border bg-surface p-4 shadow-xs",
    available &&
      "transition duration-200 hover:-translate-y-0.5 hover:border-(--cat) hover:shadow-md focus-visible:border-(--cat) motion-reduce:hover:translate-y-0 dark:hover:shadow-black/40",
    !available && "opacity-70",
  );
  const href = `/${locale}/${tool.slug[locale]}`;

  return (
    <li style={categoryStyle(tool.category)}>
      {available && isIsolatedPath(href) ? (
        // Full page load, so the page gets its cross-origin isolation headers.
        <a href={href} className={className}>
          {body}
        </a>
      ) : available ? (
        <Link href={`/${tool.slug[locale]}`} className={className}>
          {body}
        </Link>
      ) : (
        <div className={className} aria-disabled="true">
          {body}
        </div>
      )}
    </li>
  );
}

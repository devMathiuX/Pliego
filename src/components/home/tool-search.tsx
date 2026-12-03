"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { isIsolatedPath } from "@/tools/isolation";
import { cn } from "@/lib/cn";
import { getToolsByCategory } from "@/tools/registry";
import { CATEGORIES, type ToolDefinition } from "@/tools/types";

/** Lower-case and strip accents, so "compresion" finds "compresión". */
const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Tool search plus the grid of tools grouped by category. */
export function ToolSearch() {
  const t = useTranslations();
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const needle = normalize(query.trim());

  const matches = (tool: ToolDefinition) =>
    !needle ||
    normalize(
      `${t(`tools.${tool.id}.name`)} ${t(`tools.${tool.id}.short`)} ${t(`tools.${tool.id}.keywords`)}`,
    ).includes(needle);

  const sections = CATEGORIES.map((category) => ({
    category,
    // Landing pages (e.g. "JPG to PNG") only show up when searching.
    tools: getToolsByCategory(category, needle.length > 0).filter(matches),
  })).filter((section) => section.tools.length > 0);

  return (
    <div className="space-y-10">
      <div className="relative mx-auto max-w-xl">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("home.searchPlaceholder")}
          aria-label={t("home.searchLabel")}
          className="h-12 pl-10"
        />
      </div>

      <p className="sr-only" aria-live="polite">
        {needle ? t("home.results", { count: sections.reduce((n, s) => n + s.tools.length, 0) }) : ""}
      </p>

      {sections.length === 0 && (
        <p className="text-center text-muted-foreground">{t("home.noResults")}</p>
      )}

      {sections.map(({ category, tools }) => (
        <section key={category} aria-labelledby={`cat-${category}`} className="space-y-3">
          <h2 id={`cat-${category}`} className="text-sm font-medium tracking-wide text-muted-foreground uppercase">
            {t(`categories.${category}`)}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tools.map((tool) => {
              const Icon = tool.icon;
              const body = (
                <>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                    <Icon className="size-5 text-primary-text" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 font-medium">
                      {t(`tools.${tool.id}.name`)}
                      {tool.status === "soon" && (
                        <span className="rounded-full border px-2 py-0.5 text-[11px] font-normal text-muted-foreground">
                          {t("home.soon")}
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">
                      {t(`tools.${tool.id}.short`)}
                    </span>
                  </span>
                </>
              );
              const className = "flex h-full items-start gap-3 rounded-xl border bg-surface p-4";
              return (
                <li key={tool.id}>
                  {tool.status === "available" && isIsolatedPath(`/${locale}/${tool.slug[locale]}`) ? (
                    // Full page load, so the page gets its cross-origin isolation headers.
                    <a
                      href={`/${locale}/${tool.slug[locale]}`}
                      className={cn(className, "transition-colors hover:border-primary/50 hover:bg-muted/40")}
                    >
                      {body}
                    </a>
                  ) : tool.status === "available" ? (
                    <Link
                      href={`/${tool.slug[locale]}`}
                      className={cn(className, "transition-colors hover:border-primary/50 hover:bg-muted/40")}
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className={cn(className, "opacity-70")} aria-disabled="true">
                      {body}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

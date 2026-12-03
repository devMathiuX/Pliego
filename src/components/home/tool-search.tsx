"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { FEATURED_TOOL_IDS, getToolById, getToolsByCategory } from "@/tools/registry";
import { CATEGORIES, type ToolCategory, type ToolDefinition } from "@/tools/types";
import { ToolCard, categoryStyle } from "./tool-card";

/** Lower-case and strip accents, so "compresion" finds "compresión". */
const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

const GRID = "grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4";

const FEATURED = FEATURED_TOOL_IDS.map((id) => getToolById(id)).filter(
  (tool): tool is ToolDefinition => tool !== undefined,
);

/** True when focus is in a text field, where "/" must type a slash. */
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/** Tool search, category filter pills, featured tools and the grid grouped by category. */
export function ToolSearch() {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ToolCategory | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const needle = normalize(query.trim());

  // "/" or Ctrl/⌘+K jumps to the search box.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const isK = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey);
      const isSlash = event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey && !isTyping(event.target);
      if (!isK && !isSlash) return;
      event.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const matches = (tool: ToolDefinition) =>
    !needle ||
    normalize(
      `${t(`tools.${tool.id}.name`)} ${t(`tools.${tool.id}.short`)} ${t(`tools.${tool.id}.keywords`)}`,
    ).includes(needle);

  const sections = CATEGORIES.filter((category) => !filter || category === filter)
    .map((category) => ({
      category,
      // Landing pages (e.g. "JPG to PNG") only show up when searching.
      tools: getToolsByCategory(category, needle.length > 0).filter(matches),
    }))
    .filter((section) => section.tools.length > 0);

  const showFeatured = !needle && !filter;

  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <div className="relative mx-auto max-w-xl">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("home.searchPlaceholder")}
            aria-label={t("home.searchLabel")}
            aria-keyshortcuts="/ Control+K Meta+K"
            className="h-12 rounded-xl pr-12 pl-10 shadow-xs"
          />
          {!query && (
            <kbd
              className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded-md border bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground sm:block"
              aria-hidden="true"
            >
              /
            </kbd>
          )}
        </div>

        <div
          role="group"
          aria-label={t("home.filterLabel")}
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-0"
        >
          <FilterPill active={filter === null} onClick={() => setFilter(null)}>
            {t("home.all")}
          </FilterPill>
          {CATEGORIES.map((category) => (
            <FilterPill
              key={category}
              category={category}
              active={filter === category}
              onClick={() => setFilter(filter === category ? null : category)}
            >
              {t(`categories.${category}`)}
            </FilterPill>
          ))}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {needle || filter ? t("home.results", { count: sections.reduce((n, s) => n + s.tools.length, 0) }) : ""}
      </p>

      {sections.length === 0 && <p className="text-center text-muted-foreground">{t("home.noResults")}</p>}

      {showFeatured && (
        <section aria-labelledby="featured" className="space-y-3">
          <h2 id="featured" className="text-sm font-semibold tracking-wide text-foreground uppercase">
            {t("home.featured")}
          </h2>
          <ul className={GRID}>
            {FEATURED.map((tool) => (
              <ToolCard key={tool.id} tool={tool} />
            ))}
          </ul>
        </section>
      )}

      {sections.map(({ category, tools }) => (
        <section
          key={category}
          aria-labelledby={`cat-${category}`}
          className="space-y-3"
          style={categoryStyle(category)}
        >
          <h2
            id={`cat-${category}`}
            className="flex items-center gap-2 text-sm font-semibold tracking-wide text-(--cat-text) uppercase"
          >
            <span className="size-2 rounded-full bg-(--cat)" aria-hidden="true" />
            {t(`categories.${category}`)}
          </h2>
          <ul className={GRID}>
            {tools.map((tool) => (
              <ToolCard key={tool.id} tool={tool} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function FilterPill({
  active,
  category,
  onClick,
  children,
}: {
  active: boolean;
  category?: ToolCategory;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      style={category ? categoryStyle(category) : undefined}
      className={cn(
        "inline-flex min-h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
        active
          ? "border-foreground bg-foreground text-background"
          : "bg-surface text-foreground hover:border-(--cat,var(--foreground)) hover:bg-muted",
      )}
    >
      {category && <span className="size-2 rounded-full bg-(--cat)" aria-hidden="true" />}
      {children}
    </button>
  );
}

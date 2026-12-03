"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Check, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import { SortableList } from "@/components/sortable/sortable-list";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { normalizeRotation } from "@/lib/pdf/pages";
import { canvasToBlob, renderPage } from "@/lib/pdf/pdfjs";

export interface PageItem {
  id: string;
  /** 0-based index in the source PDF. */
  index: number;
  /** Extra clockwise rotation. */
  rotate: number;
  selected?: boolean;
}

export function initialPages(count: number): PageItem[] {
  return Array.from({ length: count }, (_, index) => ({ id: `p${index}`, index, rotate: 0 }));
}

/** Thumbnails are rendered once per page and shared between re-renders. */
type ThumbCache = Map<number, Promise<string>>;

function Thumbnail({ doc, index, rotate, cache, label }: { doc: PDFDocumentProxy; index: number; rotate: number; cache: ThumbCache; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let active = true;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        let pending = cache.get(index);
        if (!pending) {
          pending = doc
            .getPage(index + 1)
            .then(async (page) => {
              const base = page.getViewport({ scale: 1 });
              const scale = (220 * Math.min(2, window.devicePixelRatio || 1)) / Math.max(base.width, base.height);
              const canvas = await renderPage(page, scale);
              page.cleanup();
              return URL.createObjectURL(await canvasToBlob(canvas, "image/jpeg", 0.8));
            });
          cache.set(index, pending);
        }
        pending.then((url) => active && setSrc(url)).catch(() => {});
      },
      { rootMargin: "300px" },
    );
    observer.observe(element);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [doc, index, cache]);

  return (
    <div ref={ref} className="flex aspect-square items-center justify-center overflow-hidden rounded-md bg-muted p-2">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- local blob preview
        <img
          src={src}
          alt={label}
          draggable={false}
          className="max-h-full max-w-full bg-white shadow-sm transition-transform"
          style={{ transform: `rotate(${rotate}deg)` }}
        />
      ) : (
        <span className="size-6 animate-pulse rounded bg-border" aria-hidden="true" />
      )}
    </div>
  );
}

/**
 * Grid of page thumbnails. Depending on the tool, pages can be dragged into a new order,
 * rotated, deleted or selected.
 */
export function PageGrid({
  doc,
  pages,
  onChange,
  reorder = false,
  rotate = false,
  remove = false,
  select = false,
}: {
  doc: PDFDocumentProxy;
  pages: PageItem[];
  onChange: (pages: PageItem[]) => void;
  reorder?: boolean;
  rotate?: boolean;
  remove?: boolean;
  select?: boolean;
}) {
  const t = useTranslations("pdf");
  const [cache] = useState<ThumbCache>(() => new Map());

  useEffect(
    () => () => {
      cache.forEach((pending) => pending.then((url) => URL.revokeObjectURL(url)).catch(() => {}));
      cache.clear();
    },
    [cache, doc],
  );

  const update = (id: string, patch: Partial<PageItem>) =>
    onChange(pages.map((page) => (page.id === id ? { ...page, ...patch } : page)));

  const tile = (page: PageItem, position: number, handleProps?: Record<string, unknown>) => {
    const label = t("pageLabel", { number: page.index + 1 });
    return (
      <div
        className={cn(
          "space-y-1.5 rounded-lg border bg-surface p-1.5",
          select && page.selected && "border-primary ring-2 ring-primary",
        )}
      >
        <div className="relative">
          {select ? (
            <button
              type="button"
              aria-pressed={!!page.selected}
              aria-label={t("selectPage", { number: page.index + 1 })}
              onClick={() => update(page.id, { selected: !page.selected })}
              className="block w-full rounded-md"
            >
              <Thumbnail doc={doc} index={page.index} rotate={page.rotate} cache={cache} label={label} />
            </button>
          ) : handleProps ? (
            <div
              {...handleProps}
              aria-label={t("dragPage", { number: page.index + 1 })}
              className="cursor-grab touch-manipulation rounded-md active:cursor-grabbing"
            >
              <Thumbnail doc={doc} index={page.index} rotate={page.rotate} cache={cache} label={label} />
            </div>
          ) : (
            <Thumbnail doc={doc} index={page.index} rotate={page.rotate} cache={cache} label={label} />
          )}
          {select && page.selected && (
            <span className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Check aria-hidden="true" className="size-4" />
            </span>
          )}
        </div>
        <div className="flex items-center justify-between gap-1">
          <span className="px-1 font-mono text-xs text-muted-foreground">
            {reorder && position !== page.index ? `${position + 1} ← ${page.index + 1}` : page.index + 1}
          </span>
          <div className="flex">
            {rotate && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9"
                  onClick={() => update(page.id, { rotate: normalizeRotation(page.rotate - 90) })}
                  aria-label={t("rotateLeft", { number: page.index + 1 })}
                >
                  <RotateCcw aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9"
                  onClick={() => update(page.id, { rotate: normalizeRotation(page.rotate + 90) })}
                  aria-label={t("rotateRight", { number: page.index + 1 })}
                >
                  <RotateCw aria-hidden="true" />
                </Button>
              </>
            )}
            {remove && (
              <Button
                variant="ghost"
                size="icon"
                className="size-9"
                disabled={pages.length <= 1}
                onClick={() => onChange(pages.filter((other) => other.id !== page.id))}
                aria-label={t("deletePage", { number: page.index + 1 })}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const gridClass = "grid grid-cols-2 gap-3 min-[420px]:grid-cols-3 sm:grid-cols-4 lg:grid-cols-5";

  if (reorder) {
    return (
      <SortableList
        items={pages}
        onReorder={onChange}
        layout="grid"
        label={t("pages")}
        className={gridClass}
        renderItem={(page, position, { handleProps }) => tile(page, position, handleProps)}
      />
    );
  }

  return (
    <ul aria-label={t("pages")} className={gridClass}>
      {pages.map((page, position) => (
        <li key={page.id}>{tile(page, position)}</li>
      ))}
    </ul>
  );
}

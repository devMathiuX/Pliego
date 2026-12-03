"use client";

import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, GripVertical, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/format-bytes";
import { SortableList, moveItem } from "./sortable-list";

export interface ListedFile {
  id: string;
  file: File;
}

let counter = 0;
export function toListed(files: File[]): ListedFile[] {
  return files.map((file) => ({ id: `l${Date.now().toString(36)}${(counter++).toString(36)}`, file }));
}

/** Files in a chosen order (merge, images to PDF): drag, or use the arrow buttons. */
export function FileOrderList<T extends ListedFile>({
  items,
  onChange,
  renderThumb,
  renderDetail,
  label,
}: {
  items: T[];
  onChange: (items: T[]) => void;
  renderThumb?: (item: T) => ReactNode;
  renderDetail?: (item: T) => ReactNode;
  label: string;
}) {
  const t = useTranslations("task");
  const locale = useLocale();
  if (items.length === 0) return null;

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">{t("orderHint")}</p>
      <SortableList
        items={items}
        onReorder={onChange}
        label={label}
        className="divide-y rounded-xl border bg-surface"
        itemClassName="bg-surface first:rounded-t-xl last:rounded-b-xl"
        renderItem={(item, index, { handleProps }) => (
          <div className="flex items-center gap-2 p-2 sm:gap-3">
            <button
              type="button"
              {...handleProps}
              aria-label={t("dragHandle", { name: item.file.name })}
              className="flex size-11 shrink-0 cursor-grab touch-manipulation items-center justify-center rounded-lg text-muted-foreground hover:bg-muted active:cursor-grabbing"
            >
              <GripVertical aria-hidden="true" className="size-4" />
            </button>
            <span className="w-6 shrink-0 text-center font-mono text-xs text-muted-foreground">{index + 1}</span>
            {renderThumb?.(item)}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{item.file.name}</p>
              <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                <span className="font-mono">{formatBytes(item.file.size, locale)}</span>
                {renderDetail?.(item)}
              </p>
            </div>
            <div className="flex shrink-0">
              <Button
                variant="ghost"
                size="icon"
                disabled={index === 0}
                onClick={() => onChange(moveItem(items, index, index - 1))}
                aria-label={t("moveUp", { name: item.file.name })}
              >
                <ArrowUp aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                disabled={index === items.length - 1}
                onClick={() => onChange(moveItem(items, index, index + 1))}
                aria-label={t("moveDown", { name: item.file.name })}
                className="hidden sm:inline-flex"
              >
                <ArrowDown aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onChange(items.filter((other) => other.id !== item.id))}
                aria-label={t("removeFile", { name: item.file.name })}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      />
    </div>
  );
}

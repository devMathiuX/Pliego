"use client";

import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AlertCircle, CheckCircle2, Download, FileIcon, Loader2, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format-bytes";
import type { QueueItem } from "./use-file-queue";

interface FileQueueProps {
  items: QueueItem[];
  onCancel: (id: string) => void;
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
  onDownload: (item: QueueItem) => void;
  /** Extra info under the file name, e.g. "1.2 MB → 340 KB (−72 %)". */
  renderDetails?: (item: QueueItem) => ReactNode;
  /** Optional selection (used to choose which file the before/after comparator shows). */
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Tooltip of the selectable file name (default: "Show in the comparator"). */
  selectTitle?: string;
}

/** Visual batch queue: one row per file with its size, status, progress and actions. */
export function FileQueue({
  items,
  onCancel,
  onRemove,
  onRetry,
  onDownload,
  renderDetails,
  selectedId,
  onSelect,
  selectTitle,
}: FileQueueProps) {
  const t = useTranslations("queue");
  const tErrors = useTranslations("errors");
  const locale = useLocale();

  if (items.length === 0) return null;

  const done = items.filter((item) => item.status === "done").length;

  return (
    <section aria-label={t("label")} className="space-y-2">
      {/* Screen readers hear a short summary whenever the counts change. */}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {t("summary", { done, total: items.length })}
      </p>
      <ul className="divide-y rounded-xl border bg-surface">
        {items.map((item) => {
          const selectable = onSelect && item.status === "done";
          const selected = selectable && selectedId === item.id;
          return (
            <li
              key={item.id}
              className={cn(
                "flex items-center gap-3 p-3 first:rounded-t-xl last:rounded-b-xl",
                selected && "bg-muted",
              )}
            >
              <StatusIcon status={item.status} />
              <div className="min-w-0 flex-1">
                {selectable ? (
                  <button
                    type="button"
                    onClick={() => onSelect(item.id)}
                    aria-pressed={selected}
                    className="block max-w-full truncate rounded text-left text-sm font-medium hover:underline"
                    title={selectTitle ?? t("compare")}
                  >
                    {item.file.name}
                  </button>
                ) : (
                  <p className="truncate text-sm font-medium">{item.file.name}</p>
                )}
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                  <span className="font-mono">{formatBytes(item.file.size, locale)}</span>
                  <span aria-hidden="true">·</span>
                  {item.status === "error" && item.error ? (
                    <span className="text-destructive">{tErrors(item.error)}</span>
                  ) : (
                    <span>{t(`status.${item.status}`)}</span>
                  )}
                  {renderDetails?.(item)}
                </div>
                {item.status === "processing" && (
                  <Progress
                    className="mt-2"
                    value={Math.round(item.progress * 100)}
                    aria-label={t("progressOf", { name: item.file.name })}
                  />
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {item.status === "done" && (
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => onDownload(item)}
                    aria-label={t("download", { name: item.file.name })}
                  >
                    <Download />
                  </Button>
                )}
                {item.status === "error" && item.error !== "tooLarge" && item.error !== "unsupportedType" && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onRetry(item.id)}
                    aria-label={t("retry", { name: item.file.name })}
                  >
                    <RotateCcw />
                  </Button>
                )}
                {item.status === "processing" || item.status === "queued" ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onCancel(item.id)}
                    aria-label={t("cancel", { name: item.file.name })}
                  >
                    <X />
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onRemove(item.id)}
                    aria-label={t("remove", { name: item.file.name })}
                  >
                    <X />
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function StatusIcon({ status }: { status: QueueItem["status"] }) {
  const className = "size-5 shrink-0";
  switch (status) {
    case "queued":
      return <FileIcon className={cn(className, "text-muted-foreground")} aria-hidden="true" />;
    case "processing":
      return <Loader2 className={cn(className, "animate-spin text-primary-text")} aria-hidden="true" />;
    case "done":
      return <CheckCircle2 className={cn(className, "text-primary-text")} aria-hidden="true" />;
    case "error":
      return <AlertCircle className={cn(className, "text-destructive")} aria-hidden="true" />;
  }
}

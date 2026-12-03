"use client";

import { useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Play, RefreshCw } from "lucide-react";
import { Dropzone } from "@/components/dropzone/dropzone";
import { DownloadBar } from "@/components/file-queue/download-bar";
import { FileQueue } from "@/components/file-queue/file-queue";
import { useFileQueue, type Processor, type QueueItem } from "@/components/file-queue/use-file-queue";
import { Button } from "@/components/ui/button";
import { downloadBlob } from "@/lib/download";
import { formatBytes, percentSaved } from "@/lib/format-bytes";
import type { FileKind } from "@/lib/limits";

interface BatchToolProps {
  accept: string;
  fileKind: FileKind;
  formatsLabel: string;
  /** The tool's options panel (optional). */
  options?: ReactNode;
  /** Processes one file with the current options. Rebuilt every render. */
  processor: Processor;
  /** Changes whenever the options change, to offer "apply again". */
  optionsKey?: string;
  /** false: files wait for the start button (e.g. until a password is typed). */
  autoStart?: boolean;
  startLabel?: (count: number) => string;
  canStart?: boolean;
  /** Show "1.2 MB → 300 KB (−75%)". */
  showSaved?: boolean;
  /** Extra details for a finished file. */
  renderDetails?: (item: QueueItem) => ReactNode;
  /** Rendered after the queue (e.g. a text preview of the selected result). */
  children?: (queue: ReturnType<typeof useFileQueue>, selected: QueueItem | null) => ReactNode;
  onIdle?: () => void;
  /** Lets people pick a finished file (for a preview below the list). */
  selectable?: boolean;
}

/** Shared layout for batch tools: options → dropzone → queue → downloads. */
export function BatchTool({
  accept,
  fileKind,
  formatsLabel,
  options,
  processor,
  optionsKey = "",
  autoStart = true,
  startLabel,
  canStart = true,
  showSaved = false,
  renderDetails,
  children,
  onIdle,
  selectable = false,
}: BatchToolProps) {
  const t = useTranslations("imageTool");
  const tTask = useTranslations("task");
  const tQueue = useTranslations("queue");
  const locale = useLocale();
  const [appliedKey, setAppliedKey] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const queue = useFileQueue(
    (file, context) => {
      setAppliedKey(optionsKey);
      return processor(file, context);
    },
    { onIdle, autoStart },
  );

  const doneItems = queue.items.filter((item) => item.status === "done");
  const selected = selectable
    ? (doneItems.find((item) => item.id === selectedId) ?? doneItems[doneItems.length - 1] ?? null)
    : null;
  const optionsChanged = autoStart && appliedKey !== null && appliedKey !== optionsKey && doneItems.length > 0;

  function details(item: QueueItem) {
    if (item.status !== "done" || !item.result) return null;
    const saved = percentSaved(item.file.size, item.result.blob.size);
    return (
      <>
        <span aria-hidden="true">→</span>
        <span className="font-mono text-foreground">{formatBytes(item.result.blob.size, locale)}</span>
        {showSaved && (
          <span className={saved > 0 ? "font-mono text-primary-text" : "font-mono"}>
            {saved > 0 ? `−${saved}%` : saved < 0 ? `+${-saved}%` : "0%"}
          </span>
        )}
        {renderDetails?.(item)}
      </>
    );
  }

  return (
    <div className="space-y-6">
      {(options || optionsChanged) && (
        <section aria-label={t("options")} className="space-y-5 rounded-xl border bg-surface p-4 sm:p-5">
          {options}
          {optionsChanged && (
            <Button variant="outline" onClick={queue.reprocessAll} disabled={queue.isBusy}>
              <RefreshCw aria-hidden="true" />
              {t("reapply")}
            </Button>
          )}
        </section>
      )}

      <Dropzone accept={accept} fileKind={fileKind} formatsLabel={formatsLabel} onFiles={queue.add} />

      {!autoStart && queue.pending > 0 && (
        <Button size="lg" onClick={queue.start} disabled={queue.isBusy || !canStart} className="w-full sm:w-auto">
          <Play aria-hidden="true" />
          {startLabel ? startLabel(queue.pending) : tTask("start", { count: queue.pending })}
        </Button>
      )}

      <FileQueue
        items={queue.items}
        onCancel={queue.cancel}
        onRemove={queue.remove}
        onRetry={queue.retry}
        onDownload={(item) => item.result && downloadBlob(item.result.blob, item.result.name)}
        renderDetails={details}
        selectedId={selectable ? (selected?.id ?? null) : undefined}
        onSelect={selectable ? setSelectedId : undefined}
        selectTitle={tTask("showPreview")}
      />

      <DownloadBar items={queue.items} zipName={tQueue("zipName")} onClear={queue.clear} />

      {children?.(queue, selected)}
    </div>
  );
}

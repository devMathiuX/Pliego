"use client";

import { useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Play, RefreshCw } from "lucide-react";
import { BeforeAfter } from "@/components/before-after/before-after";
import { Dropzone } from "@/components/dropzone/dropzone";
import { DownloadBar } from "@/components/file-queue/download-bar";
import { FileQueue } from "@/components/file-queue/file-queue";
import { useFileQueue, type QueueItem } from "@/components/file-queue/use-file-queue";
import { Button } from "@/components/ui/button";
import { downloadBlob } from "@/lib/download";
import { formatBytes, percentSaved } from "@/lib/format-bytes";
import { createImageProcessor, useImageWorker } from "@/lib/image/client";
import type { ImageJob } from "@/lib/image/job";
import { useObjectUrl } from "@/lib/use-object-url";

interface ImageBatchToolProps {
  accept: string;
  formatsLabel: string;
  /** The tool's options panel. */
  options: ReactNode;
  /** Builds the job for a file from the current options. */
  getJob: (file: File) => ImageJob;
  /** Changes whenever the options change, to offer "apply again". */
  optionsKey: string;
  /** Suffix for output names, e.g. "-resized" (default: same name, new extension). */
  suffix?: string;
  /** Show sizes saved and the before/after comparator. */
  compare?: "size" | "visual" | "both" | "none";
  /** false: wait for the "Process" button (used by crop, which needs a preview first). */
  autoStart?: boolean;
  /** Rendered between the dropzone and the queue; receives the queue (e.g. the crop preview). */
  children?: (queue: ReturnType<typeof useFileQueue>) => ReactNode;
  startLabel?: string;
  /** false disables the start button (e.g. a watermark without text or logo). */
  canStart?: boolean;
}

/**
 * Shared layout for batch image tools: options → dropzone → queue → downloads → comparison.
 * All work happens in one image worker (decode → transform → encode).
 */
export function ImageBatchTool({
  accept,
  formatsLabel,
  options,
  getJob,
  optionsKey,
  suffix,
  compare = "both",
  autoStart = true,
  children,
  startLabel,
  canStart = true,
}: ImageBatchToolProps) {
  const t = useTranslations("imageTool");
  const tQueue = useTranslations("queue");
  const locale = useLocale();
  const worker = useImageWorker();

  const [appliedKey, setAppliedKey] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Rebuilt every render; the queue always calls the latest one, so it sees the current options.
  const processor = createImageProcessor(
    worker,
    (file) => {
      setAppliedKey(optionsKey);
      return getJob(file);
    },
    { suffix },
  );
  const queue = useFileQueue(processor, { onIdle: () => worker.releaseLater(), autoStart });

  const doneItems = queue.items.filter((item) => item.status === "done");
  const selected =
    doneItems.find((item) => item.id === selectedId) ?? doneItems[doneItems.length - 1] ?? null;
  const optionsChanged = appliedKey !== null && appliedKey !== optionsKey && doneItems.length > 0;
  const showSize = compare === "size" || compare === "both";
  const showVisual = compare === "visual" || compare === "both";

  function renderDetails(item: QueueItem) {
    if (item.status !== "done" || !item.result) return null;
    const saved = percentSaved(item.file.size, item.result.blob.size);
    return (
      <>
        <span aria-hidden="true">→</span>
        <span className="font-mono text-foreground">{formatBytes(item.result.blob.size, locale)}</span>
        {item.result.width && item.result.height && (
          <span className="font-mono">
            {item.result.width}×{item.result.height}
          </span>
        )}
        {showSize && (
          <span className={saved > 0 ? "font-mono text-primary-text" : "font-mono"}>
            {saved > 0 ? `−${saved}%` : saved < 0 ? `+${-saved}%` : "0%"}
          </span>
        )}
        {item.result.note === "keptOriginal" && <span>{t("keptOriginal")}</span>}
      </>
    );
  }

  return (
    <div className="space-y-6">
      <section aria-label={t("options")} className="space-y-5 rounded-xl border bg-surface p-4 sm:p-5">
        {options}
        {optionsChanged && (
          <Button variant="outline" onClick={queue.reprocessAll} disabled={queue.isBusy}>
            <RefreshCw aria-hidden="true" />
            {t("reapply")}
          </Button>
        )}
      </section>

      <Dropzone accept={accept} fileKind="image" formatsLabel={formatsLabel} onFiles={queue.add} />

      {children?.(queue)}

      {!autoStart && queue.pending > 0 && (
        <Button size="lg" onClick={queue.start} disabled={queue.isBusy || !canStart} className="w-full sm:w-auto">
          <Play aria-hidden="true" />
          {startLabel ?? t("start", { count: queue.pending })}
        </Button>
      )}

      <FileQueue
        items={queue.items}
        onCancel={queue.cancel}
        onRemove={queue.remove}
        onRetry={queue.retry}
        onDownload={(item) => item.result && downloadBlob(item.result.blob, item.result.name)}
        renderDetails={renderDetails}
        selectedId={showVisual ? (selected?.id ?? null) : undefined}
        onSelect={showVisual ? setSelectedId : undefined}
      />

      <DownloadBar items={queue.items} zipName={tQueue("zipName")} onClear={queue.clear} />

      {showVisual && selected?.result && <Comparison item={selected} />}
    </div>
  );
}

function Comparison({ item }: { item: QueueItem }) {
  const t = useTranslations("imageTool");
  const locale = useLocale();
  const beforeUrl = useObjectUrl(item.file);
  const afterUrl = useObjectUrl(item.result?.blob);
  if (!beforeUrl || !afterUrl || !item.result) return null;

  const saved = percentSaved(item.file.size, item.result.blob.size);
  return (
    <section aria-labelledby="image-compare" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="image-compare" className="text-base font-semibold">
          {t("compareTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">
          <span className="font-mono">{formatBytes(item.file.size, locale)}</span>
          {" → "}
          <span className="font-mono text-foreground">{formatBytes(item.result.blob.size, locale)}</span>
          {saved > 0 && (
            <span className="ml-2 font-mono font-medium text-primary-text">{t("saved", { percent: saved })}</span>
          )}
        </p>
      </div>
      <BeforeAfter
        beforeSrc={beforeUrl}
        afterSrc={afterUrl}
        beforeLabel={t("before")}
        afterLabel={t("after")}
        sliderLabel={t("compareSlider")}
      />
    </section>
  );
}

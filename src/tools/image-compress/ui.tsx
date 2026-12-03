"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { proxy, transfer } from "comlink";
import { useLocale, useTranslations } from "next-intl";
import { RefreshCw } from "lucide-react";
import { BeforeAfter } from "@/components/before-after/before-after";
import { Dropzone } from "@/components/dropzone/dropzone";
import { DownloadBar } from "@/components/file-queue/download-bar";
import { FileQueue } from "@/components/file-queue/file-queue";
import { useFileQueue, type Processor, type QueueItem } from "@/components/file-queue/use-file-queue";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { downloadBlob } from "@/lib/download";
import { PliegoError } from "@/lib/errors";
import { replaceExtension } from "@/lib/file-name";
import { formatBytes, percentSaved } from "@/lib/format-bytes";
import { readPref, writePref } from "@/lib/storage";
import { useObjectUrl } from "@/lib/use-object-url";
import { WorkerHandle } from "@/lib/worker-client";
import {
  ACCEPT,
  DEFAULT_OPTIONS,
  FORMAT_INFO,
  OUTPUT_FORMATS,
  isCompressOptions,
  type CompressOptions,
  type FormatChoice,
} from "./codecs";
import type { ImageCompressWorker } from "./worker";

const PREF_KEY = "image-compress:options";

export default function ImageCompressTool() {
  const t = useTranslations("imageCompress");
  const tQueue = useTranslations("queue");
  const locale = useLocale();

  const [options, setOptions] = useState<CompressOptions>(DEFAULT_OPTIONS);
  const [appliedOptions, setAppliedOptions] = useState<CompressOptions | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Restore the last options (after hydration, so server and client HTML match).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is client-only
    setOptions(readPref(PREF_KEY, DEFAULT_OPTIONS, isCompressOptions));
  }, []);

  const worker = useMemo(
    () =>
      new WorkerHandle<ImageCompressWorker>(
        () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
      ),
    [],
  );
  useEffect(() => () => worker.terminate(), [worker]);

  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  const processor: Processor = async (file, { signal, onProgress }) => {
    const current = optionsRef.current;
    setAppliedOptions(current);
    const input = await file.arrayBuffer();
    if (signal.aborted) throw new PliegoError("canceled");

    // Terminating the worker is the only way to stop a WASM codec mid-run.
    const aborted = new Promise<never>((_, reject) => {
      signal.addEventListener(
        "abort",
        () => {
          worker.terminate();
          reject(new PliegoError("canceled"));
        },
        { once: true },
      );
    });
    aborted.catch(() => {}); // the race below handles it; avoid an unhandled rejection

    const result = await Promise.race([
      worker.api.compress(transfer(input, [input]), current, proxy(onProgress)),
      aborted,
    ]);
    const info = FORMAT_INFO[result.format];
    return {
      blob: new Blob([result.buffer], { type: info.mime }),
      name: replaceExtension(file.name, info.extension),
      note: result.keptOriginal ? "keptOriginal" : undefined,
    };
  };

  const queue = useFileQueue(processor, { onIdle: () => worker.releaseLater() });

  function updateOptions(patch: Partial<CompressOptions>) {
    setOptions((previous) => {
      const next = { ...previous, ...patch };
      writePref(PREF_KEY, next);
      return next;
    });
  }

  const doneItems = queue.items.filter((item) => item.status === "done");
  const selected =
    doneItems.find((item) => item.id === selectedId) ?? doneItems[doneItems.length - 1] ?? null;
  const optionsChanged =
    appliedOptions !== null &&
    doneItems.length > 0 &&
    (appliedOptions.format !== options.format || appliedOptions.quality !== options.quality);
  const isLossless = options.format === "png";

  function renderDetails(item: QueueItem) {
    if (item.status !== "done" || !item.result) return null;
    const saved = percentSaved(item.file.size, item.result.blob.size);
    return (
      <>
        <span aria-hidden="true">→</span>
        <span className="font-mono text-foreground">{formatBytes(item.result.blob.size, locale)}</span>
        <span className={saved > 0 ? "font-mono text-primary-text" : "font-mono"}>
          {saved > 0 ? `−${saved}%` : saved < 0 ? `+${-saved}%` : "0%"}
        </span>
        {item.result.note === "keptOriginal" && <span>{t("keptOriginal")}</span>}
      </>
    );
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="ic-options" className="space-y-5 rounded-xl border bg-surface p-4 sm:p-5">
        <h2 id="ic-options" className="sr-only">
          {t("options")}
        </h2>
        <div className="space-y-2">
          <p id="ic-format" className="text-sm font-medium">
            {t("format")}
          </p>
          <ToggleGroup
            type="single"
            aria-labelledby="ic-format"
            value={options.format}
            onValueChange={(value) => value && updateOptions({ format: value as FormatChoice })}
          >
            <ToggleGroupItem value="original">{t("formatOriginal")}</ToggleGroupItem>
            {OUTPUT_FORMATS.map((format) => (
              <ToggleGroupItem key={format} value={format}>
                {FORMAT_INFO[format].label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className="space-y-1">
          <div className="flex items-baseline justify-between">
            <p id="ic-quality" className="text-sm font-medium">
              {t("quality")}
            </p>
            <span className="font-mono text-sm text-muted-foreground">
              {isLossless ? "—" : options.quality}
            </span>
          </div>
          <Slider
            aria-labelledby="ic-quality"
            min={1}
            max={100}
            step={1}
            disabled={isLossless}
            value={[options.quality]}
            onValueChange={([value]) => value !== undefined && updateOptions({ quality: value })}
          />
          <p className="text-xs text-muted-foreground">
            {isLossless ? t("pngLossless") : t("qualityHint")}
          </p>
        </div>
        {optionsChanged && (
          <Button variant="outline" onClick={queue.reprocessAll} disabled={queue.isBusy}>
            <RefreshCw aria-hidden="true" />
            {t("reapply")}
          </Button>
        )}
      </section>

      <Dropzone
        accept={ACCEPT}
        fileKind="image"
        formatsLabel="JPG, PNG, WebP, AVIF, GIF"
        onFiles={queue.add}
      />

      <FileQueue
        items={queue.items}
        onCancel={queue.cancel}
        onRemove={queue.remove}
        onRetry={queue.retry}
        onDownload={(item) => item.result && downloadBlob(item.result.blob, item.result.name)}
        renderDetails={renderDetails}
        selectedId={selected?.id ?? null}
        onSelect={setSelectedId}
      />

      <DownloadBar items={queue.items} zipName={tQueue("zipName")} onClear={queue.clear} />

      {selected?.result && <Comparison item={selected} />}
    </div>
  );
}

function Comparison({ item }: { item: QueueItem }) {
  const t = useTranslations("imageCompress");
  const locale = useLocale();
  const beforeUrl = useObjectUrl(item.file);
  const afterUrl = useObjectUrl(item.result?.blob);
  if (!beforeUrl || !afterUrl || !item.result) return null;

  const saved = percentSaved(item.file.size, item.result.blob.size);
  return (
    <section aria-labelledby="ic-compare" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="ic-compare" className="text-base font-semibold">
          {t("compareTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">
          <span className="font-mono">{formatBytes(item.file.size, locale)}</span>
          {" → "}
          <span className="font-mono text-foreground">{formatBytes(item.result.blob.size, locale)}</span>
          {saved > 0 && (
            <span className="ml-2 font-mono font-medium text-primary-text">
              {t("saved", { percent: saved })}
            </span>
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

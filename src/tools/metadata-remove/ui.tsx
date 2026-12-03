"use client";

import { useTranslations } from "next-intl";
import { Dropzone } from "@/components/dropzone/dropzone";
import { DownloadBar } from "@/components/file-queue/download-bar";
import { FileQueue } from "@/components/file-queue/file-queue";
import { useFileQueue } from "@/components/file-queue/use-file-queue";
import { downloadBlob } from "@/lib/download";
import { useImageWorker } from "@/lib/image/client";
import { RASTER_ACCEPT } from "@/lib/image/formats";
import { createStripProcessor } from "@/lib/metadata/client";

export default function MetadataRemoveTool() {
  const t = useTranslations("metadata");
  const tQueue = useTranslations("queue");
  const worker = useImageWorker();
  const queue = useFileQueue(createStripProcessor(worker), { onIdle: () => worker.releaseLater() });

  return (
    <div className="space-y-6">
      <p className="rounded-xl border bg-surface p-4 text-sm text-muted-foreground">{t("removeExplainer")}</p>
      <Dropzone accept={RASTER_ACCEPT} fileKind="image" formatsLabel="JPG, PNG, WebP, AVIF, HEIC" onFiles={queue.add} />
      <FileQueue
        items={queue.items}
        onCancel={queue.cancel}
        onRemove={queue.remove}
        onRetry={queue.retry}
        onDownload={(item) => item.result && downloadBlob(item.result.blob, item.result.name)}
        renderDetails={(item) =>
          item.result?.note === "reencoded" ? <span>{t("reencoded")}</span> : item.status === "done" ? <span>{t("cleaned")}</span> : null
        }
      />
      <DownloadBar items={queue.items} zipName={tQueue("zipName")} onClear={queue.clear} />
    </div>
  );
}

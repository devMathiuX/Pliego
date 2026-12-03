"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Archive, Share2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { canShareFiles, downloadBlob, shareFiles } from "@/lib/download";
import { createZip } from "@/lib/zip";
import type { QueueItem } from "./use-file-queue";

interface DownloadBarProps {
  items: QueueItem[];
  zipName: string;
  onClear: () => void;
}

/** "Download all as ZIP", "Share" (Web Share API, mostly mobile) and "Clear". */
export function DownloadBar({ items, zipName, onClear }: DownloadBarProps) {
  const t = useTranslations("queue");
  const [zipping, setZipping] = useState(false);

  const done = items.filter(
    (item): item is QueueItem & { result: NonNullable<QueueItem["result"]> } =>
      item.status === "done" && item.result !== undefined,
  );
  const files = done.map(
    (item) => new File([item.result.blob], item.result.name, { type: item.result.blob.type }),
  );
  const shareable = canShareFiles(files);

  if (items.length === 0) return null;

  async function downloadAll() {
    const [single] = done;
    if (done.length === 1 && single) {
      downloadBlob(single.result.blob, single.result.name);
      return;
    }
    setZipping(true);
    try {
      const zip = await createZip(done.map((item) => ({ name: item.result.name, blob: item.result.blob })));
      downloadBlob(zip, zipName);
    } finally {
      setZipping(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button onClick={downloadAll} disabled={done.length === 0 || zipping}>
        <Archive aria-hidden="true" />
        {done.length > 1 ? t("downloadAllZip", { count: done.length }) : t("downloadOne")}
      </Button>
      {shareable && (
        <Button variant="outline" onClick={() => void shareFiles(files, zipName)}>
          <Share2 aria-hidden="true" />
          {t("share")}
        </Button>
      )}
      <Button variant="ghost" onClick={onClear} className="ml-auto">
        <Trash2 aria-hidden="true" />
        {t("clear")}
      </Button>
    </div>
  );
}

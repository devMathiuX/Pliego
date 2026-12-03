"use client";

import { useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Archive, Download, FileIcon, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { canShareFiles, downloadBlob, shareFiles } from "@/lib/download";
import { formatBytes } from "@/lib/format-bytes";
import { createZip } from "@/lib/zip";

export interface OutputFile {
  name: string;
  blob: Blob;
  /** Short extra info, e.g. "3 pages". */
  detail?: ReactNode;
}

/** Results of a task: one row per file with its own download, plus "all as ZIP" and "Share". */
export function OutputFiles({ files, zipName, title }: { files: OutputFile[]; zipName: string; title?: string }) {
  const t = useTranslations("queue");
  const tTask = useTranslations("task");
  const locale = useLocale();
  const [zipping, setZipping] = useState(false);
  if (files.length === 0) return null;

  const shareList = files.map((file) => new File([file.blob], file.name, { type: file.blob.type }));
  const shareable = canShareFiles(shareList);

  async function downloadAll() {
    setZipping(true);
    try {
      downloadBlob(await createZip(files), zipName);
    } finally {
      setZipping(false);
    }
  }

  return (
    <section aria-label={title ?? tTask("results")} className="space-y-3">
      <h2 className="text-base font-semibold">{title ?? tTask("results")}</h2>
      <ul className="divide-y rounded-xl border bg-surface">
        {files.map((file, index) => (
          <li key={`${file.name}-${index}`} className="flex items-center gap-3 p-3">
            <FileIcon aria-hidden="true" className="size-5 shrink-0 text-primary-text" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{file.name}</p>
              <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                <span className="font-mono">{formatBytes(file.blob.size, locale)}</span>
                {file.detail}
              </p>
            </div>
            <Button variant="outline" size="icon" onClick={() => downloadBlob(file.blob, file.name)} aria-label={t("download", { name: file.name })}>
              <Download aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        {files.length === 1 && files[0] ? (
          <Button onClick={() => files[0] && downloadBlob(files[0].blob, files[0].name)}>
            <Download aria-hidden="true" />
            {t("downloadOne")}
          </Button>
        ) : (
          <Button onClick={downloadAll} disabled={zipping}>
            <Archive aria-hidden="true" />
            {t("downloadAllZip", { count: files.length })}
          </Button>
        )}
        {shareable && (
          <Button variant="outline" onClick={() => void shareFiles(shareList, zipName)}>
            <Share2 aria-hidden="true" />
            {t("share")}
          </Button>
        )}
      </div>
    </section>
  );
}

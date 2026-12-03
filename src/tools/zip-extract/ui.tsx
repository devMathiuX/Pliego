"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Download, Search } from "lucide-react";
import { SingleFile } from "@/components/pdf/single-file";
import { ErrorNote } from "@/components/task/error-note";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useArchiveWorker } from "@/lib/archive/client";
import type { ArchiveEntry } from "@/lib/archive/archive.worker";
import { downloadBlob } from "@/lib/download";
import { toErrorCode, type ErrorCode } from "@/lib/errors";
import { formatBytes } from "@/lib/format-bytes";
import { Progress } from "@/components/ui/progress";

const ZIP_ACCEPT = "application/zip,application/x-zip-compressed,.zip";

export default function ZipExtractTool() {
  const t = useTranslations("archive");
  const tQueue = useTranslations("queue");
  const locale = useLocale();
  const worker = useArchiveWorker();
  const [file, setFile] = useState<File | null>(null);
  const [entries, setEntries] = useState<ArchiveEntry[] | null>(null);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [query, setQuery] = useState("");
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    if (!file) return;
    let active = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading starts when a file is chosen
    setOpening(true);
    void file
      .arrayBuffer()
      .then((buffer) => worker.api.open(new Uint8Array(buffer)))
      .then((list) => active && setEntries(list.sort((a, b) => a.path.localeCompare(b.path))))
      .catch((reason: unknown) => active && setError(toErrorCode(reason)))
      .finally(() => active && setOpening(false));
    return () => {
      active = false;
    };
  }, [file, worker]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (entries ?? []).filter((entry) => !needle || entry.path.toLowerCase().includes(needle));
  }, [entries, query]);

  async function download(entry: ArchiveEntry) {
    try {
      const bytes = await worker.api.read(entry.path);
      downloadBlob(new Blob([bytes as Uint8Array<ArrayBuffer>]), entry.path.split("/").pop() || entry.path);
    } catch (reason) {
      setError(toErrorCode(reason));
    }
  }

  const total = (entries ?? []).reduce((sum, entry) => sum + entry.size, 0);

  return (
    <div className="space-y-6">
      <SingleFile
        file={file}
        onFile={(next) => {
          setFile(next);
          setEntries(null);
          setError(null);
          setQuery("");
          if (!next) void worker.api.close();
        }}
        onError={setError}
        accept={ZIP_ACCEPT}
        fileKind="archive"
        formatsLabel="ZIP"
        detail={entries && <span>{t("fileCount", { count: entries.length })}</span>}
      />
      <ErrorNote error={error} />
      {opening && <Progress aria-label={t("opening")} className="animate-pulse" value={50} />}

      {entries && (
        <section aria-label={t("contents")} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              {t("fileCount", { count: entries.length })} · <span className="font-mono">{formatBytes(total, locale)}</span> {t("uncompressed")}
            </p>
            {entries.length > 8 && (
              <div className="relative w-full sm:w-64">
                <Search aria-hidden="true" className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("filter")} aria-label={t("filter")} className="pl-9" />
              </div>
            )}
          </div>
          <ul className="divide-y rounded-xl border bg-surface">
            {shown.map((entry) => (
              <li key={entry.path} className="flex items-center gap-2 px-3 py-1.5">
                <span className="min-w-0 flex-1 truncate font-mono text-xs" title={entry.path}>
                  {entry.path}
                </span>
                <span className="font-mono text-xs text-muted-foreground">{formatBytes(entry.size, locale)}</span>
                <Button variant="ghost" size="icon" onClick={() => void download(entry)} aria-label={tQueue("download", { name: entry.path })}>
                  <Download aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">{t("extractHint")}</p>
        </section>
      )}
    </div>
  );
}

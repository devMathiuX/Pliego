"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Eraser, MapPin, X } from "lucide-react";
import { Dropzone } from "@/components/dropzone/dropzone";
import { Button } from "@/components/ui/button";
import { downloadBlob } from "@/lib/download";
import { toErrorCode, type ErrorCode } from "@/lib/errors";
import { formatBytes } from "@/lib/format-bytes";
import { useImageWorker } from "@/lib/image/client";
import { RASTER_ACCEPT } from "@/lib/image/formats";
import { createStripProcessor } from "@/lib/metadata/client";
import { FIELD_GROUPS, formatCoordinates, readImageMetadata, type MetadataReport } from "@/lib/metadata/read";

interface Entry {
  id: string;
  file: File;
  report?: MetadataReport;
  error?: ErrorCode;
}

let counter = 0;

export default function MetadataViewTool() {
  const t = useTranslations("metadata");
  const tErrors = useTranslations("errors");
  const locale = useLocale();
  const [entries, setEntries] = useState<Entry[]>([]);

  function add(files: File[], rejected: { file: File; error: ErrorCode }[]) {
    const fresh: Entry[] = files.map((file) => ({ id: `m${counter++}`, file }));
    const failed: Entry[] = rejected.map(({ file, error }) => ({ id: `m${counter++}`, file, error }));
    setEntries((previous) => [...fresh, ...failed, ...previous]);
    for (const entry of fresh) {
      readImageMetadata(entry.file, locale)
        .then((report) => setEntries((list) => list.map((e) => (e.id === entry.id ? { ...e, report } : e))))
        .catch((error: unknown) =>
          setEntries((list) => list.map((e) => (e.id === entry.id ? { ...e, error: toErrorCode(error) } : e))),
        );
    }
  }

  return (
    <div className="space-y-6">
      <Dropzone accept={RASTER_ACCEPT} fileKind="image" formatsLabel="JPG, PNG, WebP, AVIF, HEIC" onFiles={add} />
      <p className="sr-only" aria-live="polite">
        {entries.filter((e) => e.report).length > 0 ? t("readCount", { count: entries.filter((e) => e.report).length }) : ""}
      </p>
      {entries.map((entry) => (
        <article key={entry.id} className="space-y-4 rounded-xl border bg-surface p-4 sm:p-5">
          <header className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate font-medium">{entry.file.name}</h2>
              <p className="text-xs text-muted-foreground">
                <span className="font-mono">{formatBytes(entry.file.size, locale)}</span>
                {entry.report && ` · ${entry.report.formatLabel}`}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("close", { name: entry.file.name })}
              onClick={() => setEntries((list) => list.filter((e) => e.id !== entry.id))}
            >
              <X />
            </Button>
          </header>
          {entry.error && <p className="text-sm text-destructive">{tErrors(entry.error)}</p>}
          {!entry.error && !entry.report && <p className="text-sm text-muted-foreground">{t("reading")}</p>}
          {entry.report && <Report file={entry.file} report={entry.report} />}
        </article>
      ))}
    </div>
  );
}

function Report({ file, report }: { file: File; report: MetadataReport }) {
  const t = useTranslations("metadata");
  const tErrors = useTranslations("errors");
  const locale = useLocale();
  const worker = useImageWorker();
  const [cleaning, setCleaning] = useState(false);
  const [error, setError] = useState<ErrorCode | null>(null);

  async function clean() {
    setCleaning(true);
    setError(null);
    try {
      const strip = createStripProcessor(worker);
      const result = await strip(file, { signal: new AbortController().signal, onProgress: () => {} });
      downloadBlob(result.blob, result.name);
    } catch (cause) {
      setError(toErrorCode(cause));
    } finally {
      setCleaning(false);
    }
  }

  const curated = report.fields.filter((field) => field.group !== "other");
  const others = report.fields.filter((field) => field.group === "other");
  const label = (key: string) => (t.has(`fields.${key}`) ? t(`fields.${key}`) : key);

  return (
    <div className="space-y-4">
      {report.gps && (
        <div role="note" className="flex gap-3 rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm">
          <MapPin className="mt-0.5 size-4 shrink-0 text-warning-text" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium text-warning-text">{t("gpsWarning")}</p>
            <p className="font-mono">
              {formatCoordinates(report.gps, locale, {
                n: t("cardinal.n"),
                s: t("cardinal.s"),
                e: t("cardinal.e"),
                w: t("cardinal.w"),
              })}
            </p>
            <a
              className="text-primary-text underline underline-offset-4"
              href={`https://www.openstreetmap.org/?mlat=${report.gps.latitude}&mlon=${report.gps.longitude}#map=15/${report.gps.latitude}/${report.gps.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("openMap")}
            </a>
          </div>
        </div>
      )}

      {!report.hasMetadata ? (
        <p className="text-sm text-muted-foreground">{t("none")}</p>
      ) : (
        <>
          {FIELD_GROUPS.map((group) => {
            const fields = curated.filter((field) => field.group === group);
            if (fields.length === 0) return null;
            return (
              <section key={group} className="space-y-1">
                <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{t(`groups.${group}`)}</h3>
                <dl className="divide-y rounded-lg border">
                  {fields.map((field) => (
                    <div key={field.key} className="grid gap-1 px-3 py-2 text-sm sm:grid-cols-[12rem_1fr]">
                      <dt className="text-muted-foreground">{label(field.key)}</dt>
                      <dd className="break-words">{field.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            );
          })}
          {others.length > 0 && (
            <details className="rounded-lg border">
              <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium">
                {t("allFields", { count: others.length })}
              </summary>
              <dl className="divide-y border-t">
                {others.map((field) => (
                  <div key={field.key} className="grid gap-1 px-3 py-2 text-sm sm:grid-cols-[12rem_1fr]">
                    <dt className="font-mono text-xs text-muted-foreground">{field.key}</dt>
                    <dd className="font-mono text-xs break-words">{field.value}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
          <Button variant="outline" onClick={clean} disabled={cleaning}>
            <Eraser aria-hidden="true" />
            {t("removeAndDownload")}
          </Button>
          {error && <p className="text-sm text-destructive">{tErrors(error)}</p>}
        </>
      )}
    </div>
  );
}

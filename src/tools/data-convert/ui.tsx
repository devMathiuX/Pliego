"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRightLeft } from "lucide-react";
import { Choice } from "@/components/image-tool/controls";
import { SingleFile } from "@/components/pdf/single-file";
import { ErrorNote } from "@/components/task/error-note";
import { OutputFiles, type OutputFile } from "@/components/task/output-files";
import { TaskStatus } from "@/components/task/task-status";
import { useTask } from "@/components/task/use-task";
import { Button } from "@/components/ui/button";
import { useDataWorker } from "@/lib/data/client";
import type { DataPreview } from "@/lib/data/data.worker";
import { DATA_ACCEPT, DATA_FORMATS, DATA_FORMAT_INFO, type DataFormat } from "@/lib/data/formats";
import type { Cell } from "@/lib/data/table";
import { toErrorCode, type ErrorCode } from "@/lib/errors";
import { withAbort } from "@/lib/pdf/client";
import { usePref } from "@/lib/use-pref";
import type { ToolProps } from "@/tools/types";

const isFormat = (value: unknown): value is DataFormat => DATA_FORMATS.includes(value as DataFormat);
const SHOWN_ROWS = 50;

function formatCell(cell: Cell, locale: string): string {
  if (cell === null) return "";
  if (typeof cell === "number") return cell.toLocaleString(locale, { maximumFractionDigits: 10, useGrouping: false });
  return String(cell);
}

function PreviewTable({ preview }: { preview: DataPreview }) {
  const t = useTranslations("data");
  const locale = useLocale();
  const rows = preview.rows.slice(0, SHOWN_ROWS);
  const numeric = preview.columns.map((_, column) => {
    const values = rows.map((row) => row[column]).filter((cell) => cell !== null);
    return values.length > 0 && values.every((cell) => typeof cell === "number");
  });
  return (
    <section aria-labelledby="data-preview" className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="data-preview" className="text-base font-semibold">
          {t("preview")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("summary", { rows: preview.rowCount, columns: preview.columns.length, format: DATA_FORMAT_INFO[preview.format].label })}
        </p>
      </div>
      <div className="max-h-96 overflow-auto rounded-xl border bg-surface" tabIndex={0} role="region" aria-label={t("preview")}>
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">{t("previewCaption", { shown: rows.length, total: preview.rowCount })}</caption>
          <thead className="sticky top-0 bg-muted">
            <tr>
              <th scope="col" className="w-10 px-2 py-2 text-right font-mono text-xs font-normal text-muted-foreground">
                #
              </th>
              {preview.columns.map((column, index) => (
                <th key={column} scope="col" className={`max-w-56 truncate px-3 py-2 font-medium whitespace-nowrap ${numeric[index] ? "text-right" : ""}`}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row, index) => (
              <tr key={index}>
                <td className="px-2 py-1.5 text-right font-mono text-xs text-muted-foreground">{index + 1}</td>
                {row.map((cell, column) => (
                  <td
                    key={column}
                    className={`max-w-56 truncate px-3 py-1.5 whitespace-nowrap ${typeof cell === "number" ? "text-right font-mono" : ""}`}
                    title={formatCell(cell, locale)}
                  >
                    {formatCell(cell, locale)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {preview.rowCount > rows.length && (
        <p className="text-xs text-muted-foreground">{t("previewMore", { shown: rows.length, total: preview.rowCount })}</p>
      )}
    </section>
  );
}

export default function DataConvertTool({ preset }: ToolProps) {
  const t = useTranslations("data");
  const tQueue = useTranslations("queue");
  const worker = useDataWorker();
  const [file, setFile] = useState<File | null>(null);
  const [inputError, setInputError] = useState<ErrorCode | null>(null);
  const [readAs, setReadAs] = useState<DataFormat | null>(null);
  const [preview, setPreview] = useState<DataPreview | null>(null);
  const [stored, setTarget] = usePref<DataFormat>("data-convert:to", "json", isFormat);
  const target = isFormat(preset?.to) ? preset.to : stored;
  const task = useTask<OutputFile>();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!file) return;
    let active = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- parsing starts when the file or format changes
    setLoading(true);
    setInputError(null);
    void file
      .arrayBuffer()
      .then((buffer) => worker.api.load(new Uint8Array(buffer), file.name, readAs ?? undefined))
      .then((result) => {
        if (!active) return;
        setPreview(result);
        if (!readAs) setReadAs(result.format);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setPreview(null);
        setInputError(toErrorCode(error));
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [file, readAs, worker]);

  function convert() {
    if (!file || !preview) return;
    void task.run(({ signal }) =>
      withAbort(worker, signal, async () => {
        // A canceled run terminates the worker and loses the parsed table: parse again.
        if (!(await worker.api.hasTable())) {
          await worker.api.load(new Uint8Array(await file.arrayBuffer()), file.name, readAs ?? preview.format);
        }
        const bytes = await worker.api.convert(target);
        const info = DATA_FORMAT_INFO[target];
        return {
          name: `${file.name.replace(/\.[^.]+$/, "")}.${info.extension}`,
          blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: info.mime }),
        };
      }),
    );
  }

  return (
    <div className="space-y-6">
      <SingleFile
        file={file}
        onFile={(next) => {
          setFile(next);
          setPreview(null);
          setReadAs(null);
          setInputError(null);
          task.reset();
        }}
        onError={setInputError}
        accept={DATA_ACCEPT}
        fileKind="data"
        formatsLabel="CSV, TSV, JSON, XML, YAML, Excel (.xlsx)"
      />
      <ErrorNote error={inputError} />

      {file && (preview || inputError) && (
        <section aria-label={t("options")} className="space-y-5 rounded-xl border bg-surface p-4 sm:p-5">
          <Choice<DataFormat>
            label={t("readAs")}
            value={readAs ?? preview?.format ?? "csv"}
            onChange={(format) => {
              setReadAs(format);
              task.reset();
            }}
            options={DATA_FORMATS.map((format) => ({ value: format, label: DATA_FORMAT_INFO[format].label }))}
            hint={t("readAsHint")}
          />
          {!isFormat(preset?.to) && (
            <Choice<DataFormat>
              label={t("convertTo")}
              value={target}
              onChange={(format) => {
                setTarget(format);
                task.reset();
              }}
              options={DATA_FORMATS.map((format) => ({ value: format, label: DATA_FORMAT_INFO[format].label }))}
              hint={t(`hints.${target}`)}
            />
          )}
        </section>
      )}

      {loading && (
        <p role="status" className="text-sm text-muted-foreground">
          {t("reading")}
        </p>
      )}

      {preview && (
        <>
          <Button size="lg" className="w-full sm:w-auto" disabled={task.busy || preview.rowCount === 0} onClick={convert}>
            <ArrowRightLeft aria-hidden="true" />
            {t("convertButton", { format: DATA_FORMAT_INFO[target].label })}
          </Button>
          <TaskStatus state={task.state} onCancel={task.cancel} label={t("converting")} />
          {task.state.status === "done" && <OutputFiles files={[task.state.result]} zipName={tQueue("zipName")} />}
          <PreviewTable preview={preview} />
        </>
      )}
    </div>
  );
}

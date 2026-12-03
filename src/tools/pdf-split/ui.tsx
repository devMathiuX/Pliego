"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Scissors } from "lucide-react";
import { proxy } from "comlink";
import { Choice } from "@/components/image-tool/controls";
import { PageGrid, initialPages, type PageItem } from "@/components/pdf/page-grid";
import { SingleFile } from "@/components/pdf/single-file";
import { usePdfDocument } from "@/components/pdf/use-pdf-document";
import { ErrorNote } from "@/components/task/error-note";
import { OutputFiles, type OutputFile } from "@/components/task/output-files";
import { TaskStatus } from "@/components/task/task-status";
import { useTask } from "@/components/task/use-task";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ErrorCode } from "@/lib/errors";
import { PDF_ACCEPT, outputName, readBytes, usePdfWorker, withAbort } from "@/lib/pdf/client";
import { formatPageList, parsePageRanges } from "@/lib/pdf/pages";

type Mode = "each" | "ranges" | "select";

export default function PdfSplitTool() {
  const t = useTranslations("pdf");
  const worker = usePdfWorker();
  const rangesId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [inputError, setInputError] = useState<ErrorCode | null>(null);
  const [mode, setMode] = useState<Mode>("ranges");
  const [ranges, setRanges] = useState("");
  const [pages, setPages] = useState<PageItem[]>([]);
  const pdf = usePdfDocument(file);
  const task = useTask<OutputFile[]>();

  const pageCount = pdf.status === "ready" ? pdf.doc.numPages : 0;
  // A new document starts with a fresh page list.
  const [pagesFor, setPagesFor] = useState<unknown>(null);
  if (pdf.status === "ready" && pagesFor !== pdf.doc) {
    setPagesFor(pdf.doc);
    setPages(initialPages(pdf.doc.numPages));
  }

  const parsed = mode === "ranges" ? parsePageRanges(ranges, pageCount) : null;
  const selected = pages.filter((page) => page.selected).map((page) => page.index);
  const groups: number[][] | null =
    mode === "each"
      ? Array.from({ length: pageCount }, (_, index) => [index])
      : mode === "ranges"
        ? parsed
        : selected.length > 0
          ? [selected]
          : null;

  function split() {
    if (!file || !groups) return;
    void task.run(({ signal, onProgress }) =>
      withAbort(worker, signal, async () => {
        const parts = await worker.api.split(await readBytes(file), groups, proxy(onProgress));
        worker.releaseLater();
        return parts.map((bytes, index) => {
          const label = formatPageList(groups[index] ?? []).replace(/, /g, "_");
          return {
            name: outputName(file.name, `-${t("pagesSlug")}-${label}`),
            blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }),
            detail: <span>{t("pageCount", { count: groups[index]?.length ?? 0 })}</span>,
          };
        });
      }),
    );
  }

  return (
    <div className="space-y-6">
      <SingleFile
        file={file}
        onFile={(next) => {
          setFile(next);
          setInputError(null);
          task.reset();
        }}
        onError={setInputError}
        accept={PDF_ACCEPT}
        fileKind="pdf"
        formatsLabel="PDF"
        detail={pageCount > 0 && <span>{t("pageCount", { count: pageCount })}</span>}
      />
      <ErrorNote error={inputError ?? (pdf.status === "error" ? pdf.error : null)} />

      {pdf.status === "ready" && (
        <>
          <section aria-label={t("options")} className="space-y-5 rounded-xl border bg-surface p-4 sm:p-5">
            <Choice<Mode>
              label={t("splitMode")}
              value={mode}
              onChange={(next) => {
                setMode(next);
                task.reset();
              }}
              options={[
                { value: "ranges", label: t("modeRanges") },
                { value: "each", label: t("modeEach") },
                { value: "select", label: t("modeSelect") },
              ]}
            />
            {mode === "ranges" && (
              <div className="space-y-2">
                <label htmlFor={rangesId} className="text-sm font-medium">
                  {t("rangesLabel")}
                </label>
                <Input
                  id={rangesId}
                  value={ranges}
                  onChange={(event) => setRanges(event.target.value)}
                  placeholder={pageCount > 3 ? `1-${Math.ceil(pageCount / 2)}, ${Math.ceil(pageCount / 2) + 1}-${pageCount}` : "1, 2-3"}
                  inputMode="text"
                  autoComplete="off"
                  aria-invalid={ranges.trim() !== "" && !parsed}
                  aria-describedby={`${rangesId}-hint`}
                />
                <p id={`${rangesId}-hint`} className={ranges.trim() !== "" && !parsed ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
                  {ranges.trim() !== "" && !parsed ? t("rangesInvalid", { count: pageCount }) : t("rangesHint")}
                </p>
              </div>
            )}
            {mode === "each" && <p className="text-sm text-muted-foreground">{t("eachHint", { count: pageCount })}</p>}
            {mode === "select" && <p className="text-sm text-muted-foreground">{t("selectHint")}</p>}
          </section>

          {mode === "select" && <PageGrid doc={pdf.doc} pages={pages} onChange={setPages} select />}

          <Button size="lg" className="w-full sm:w-auto" disabled={!groups || task.busy} onClick={split}>
            <Scissors aria-hidden="true" />
            {groups ? t("splitInto", { count: groups.length }) : t("split")}
          </Button>
        </>
      )}

      <TaskStatus state={task.state} onCancel={task.cancel} label={t("splitting")} />
      {task.state.status === "done" && <OutputFiles files={task.state.result} zipName={outputName(file?.name ?? "pliego", "", "zip")} />}
    </div>
  );
}

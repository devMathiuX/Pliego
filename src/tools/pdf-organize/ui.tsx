"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { RotateCcw, RotateCw, Save, Undo2 } from "lucide-react";
import { PageGrid, initialPages, type PageItem } from "@/components/pdf/page-grid";
import { SingleFile } from "@/components/pdf/single-file";
import { usePdfDocument } from "@/components/pdf/use-pdf-document";
import { ErrorNote } from "@/components/task/error-note";
import { OutputFiles, type OutputFile } from "@/components/task/output-files";
import { TaskStatus } from "@/components/task/task-status";
import { useTask } from "@/components/task/use-task";
import { Button } from "@/components/ui/button";
import type { ErrorCode } from "@/lib/errors";
import { PDF_ACCEPT, outputName, readBytes, usePdfWorker, withAbort } from "@/lib/pdf/client";
import { normalizeRotation } from "@/lib/pdf/pages";
import type { ToolProps } from "@/tools/types";

/**
 * Organize pages: drag to reorder, rotate and delete. With preset { mode: "rotate" }
 * it becomes "Rotate PDF": no reordering or deleting, plus "rotate all" buttons.
 */
export default function PdfOrganizeTool({ preset }: ToolProps) {
  const rotateOnly = preset?.mode === "rotate";
  const t = useTranslations("pdf");
  const tQueue = useTranslations("queue");
  const worker = usePdfWorker();
  const [file, setFile] = useState<File | null>(null);
  const [inputError, setInputError] = useState<ErrorCode | null>(null);
  const [pages, setPages] = useState<PageItem[]>([]);
  const pdf = usePdfDocument(file);
  const task = useTask<OutputFile>();

  const [pagesFor, setPagesFor] = useState<unknown>(null);
  if (pdf.status === "ready" && pagesFor !== pdf.doc) {
    setPagesFor(pdf.doc);
    setPages(initialPages(pdf.doc.numPages));
  }

  const pageCount = pdf.status === "ready" ? pdf.doc.numPages : 0;
  const changed = pages.length !== pageCount || pages.some((page, position) => page.index !== position || page.rotate !== 0);

  function edit(next: PageItem[]) {
    setPages(next);
    task.reset();
  }

  function rotateAll(by: number) {
    edit(pages.map((page) => ({ ...page, rotate: normalizeRotation(page.rotate + by) })));
  }

  function save() {
    if (!file) return;
    void task.run(({ signal }) =>
      withAbort(worker, signal, async () => {
        const bytes = await worker.api.organize(
          await readBytes(file),
          pages.map((page) => ({ index: page.index, rotate: page.rotate })),
        );
        worker.releaseLater();
        return {
          name: outputName(file.name, rotateOnly ? t("rotatedSuffix") : t("organizedSuffix")),
          blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }),
          detail: <span>{t("pageCount", { count: pages.length })}</span>,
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
          <div className="flex flex-wrap items-center gap-2">
            <p className="w-full text-sm text-muted-foreground sm:w-auto sm:flex-1">
              {rotateOnly ? t("rotateHint") : t("organizeHint")}
            </p>
            {rotateOnly && (
              <>
                <Button variant="outline" onClick={() => rotateAll(-90)}>
                  <RotateCcw aria-hidden="true" />
                  {t("rotateAllLeft")}
                </Button>
                <Button variant="outline" onClick={() => rotateAll(90)}>
                  <RotateCw aria-hidden="true" />
                  {t("rotateAllRight")}
                </Button>
              </>
            )}
            <Button variant="ghost" disabled={!changed} onClick={() => edit(initialPages(pageCount))}>
              <Undo2 aria-hidden="true" />
              {t("reset")}
            </Button>
          </div>

          <PageGrid doc={pdf.doc} pages={pages} onChange={edit} reorder={!rotateOnly} rotate remove={!rotateOnly} />

          <div className="sticky bottom-0 z-20 -mx-1 bg-background/90 px-1 py-3 backdrop-blur">
            <Button size="lg" className="w-full sm:w-auto" disabled={!changed || task.busy} onClick={save}>
              <Save aria-hidden="true" />
              {t("savePdf")}
            </Button>
          </div>
        </>
      )}

      <TaskStatus state={task.state} onCancel={task.cancel} label={t("saving")} />
      {task.state.status === "done" && <OutputFiles files={[task.state.result]} zipName={tQueue("zipName")} />}
    </div>
  );
}

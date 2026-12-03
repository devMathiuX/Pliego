"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Combine } from "lucide-react";
import { Dropzone } from "@/components/dropzone/dropzone";
import { FileOrderList, toListed, type ListedFile } from "@/components/sortable/file-list";
import { ErrorNote } from "@/components/task/error-note";
import { OutputFiles, type OutputFile } from "@/components/task/output-files";
import { TaskStatus } from "@/components/task/task-status";
import { useTask } from "@/components/task/use-task";
import { Button } from "@/components/ui/button";
import type { ErrorCode } from "@/lib/errors";
import { PDF_ACCEPT, readBytes, usePdfWorker, withAbort } from "@/lib/pdf/client";
import { proxy } from "comlink";

export default function PdfMergeTool() {
  const t = useTranslations("pdf");
  const tQueue = useTranslations("queue");
  const worker = usePdfWorker();
  const [files, setFiles] = useState<ListedFile[]>([]);
  const [rejected, setRejected] = useState<ErrorCode | null>(null);
  const task = useTask<OutputFile>();

  function merge() {
    void task.run(({ signal, onProgress }) =>
      withAbort(worker, signal, async () => {
        const buffers = await Promise.all(files.map((item) => readBytes(item.file)));
        const bytes = await worker.api.merge(buffers, proxy(onProgress));
        worker.releaseLater();
        return { name: t("mergedName"), blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }) };
      }),
    );
  }

  return (
    <div className="space-y-6">
      <Dropzone
        accept={PDF_ACCEPT}
        fileKind="pdf"
        formatsLabel="PDF"
        onFiles={(accepted, rejectedFiles) => {
          setRejected(rejectedFiles[0]?.error ?? null);
          setFiles((current) => [...current, ...toListed(accepted)]);
          task.reset();
        }}
      />
      <ErrorNote error={rejected} />
      <FileOrderList
        items={files}
        label={t("filesInOrder")}
        onChange={(next) => {
          setFiles(next);
          task.reset();
        }}
      />
      {files.length > 0 && (
        <Button size="lg" className="w-full sm:w-auto" disabled={files.length < 2 || task.busy} onClick={merge}>
          <Combine aria-hidden="true" />
          {files.length < 2 ? t("addAtLeastTwo") : t("mergeCount", { count: files.length })}
        </Button>
      )}
      <TaskStatus state={task.state} onCancel={task.cancel} label={t("merging")} />
      {task.state.status === "done" && <OutputFiles files={[task.state.result]} zipName={tQueue("zipName")} />}
    </div>
  );
}

"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { FileDown } from "lucide-react";
import { proxy, transfer } from "comlink";
import { Dropzone } from "@/components/dropzone/dropzone";
import { Choice } from "@/components/image-tool/controls";
import { FileOrderList, toListed, type ListedFile } from "@/components/sortable/file-list";
import { ErrorNote } from "@/components/task/error-note";
import { OutputFiles, type OutputFile } from "@/components/task/output-files";
import { TaskStatus } from "@/components/task/task-status";
import { useTask } from "@/components/task/use-task";
import { Button } from "@/components/ui/button";
import { PliegoError, type ErrorCode } from "@/lib/errors";
import { sniffImageFormat } from "@/lib/image/formats";
import { readJpegOrientation } from "@/lib/metadata/strip";
import { readBytes, usePdfWorker, withAbort } from "@/lib/pdf/client";
import type { Orientation, PageSize, PdfImage } from "@/lib/pdf/ops";
import { canvasToBlob } from "@/lib/pdf/pdfjs";
import { useObjectUrl } from "@/lib/use-object-url";
import { shapeOf, usePref } from "@/lib/use-pref";

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif";
type Margin = "none" | "small" | "large";
const MARGINS: Record<Margin, number> = { none: 0, small: 18, large: 42 };
const DEFAULTS: { pageSize: PageSize; orientation: Orientation; margin: Margin } = { pageSize: "a4", orientation: "auto", margin: "small" };

/**
 * JPEG and PNG are embedded as they are (no quality loss). Other formats, and JPEGs that
 * rely on an EXIF rotation, are redrawn by the browser first.
 */
async function toPdfImage(file: File): Promise<PdfImage> {
  const bytes = await readBytes(file);
  const format = sniffImageFormat(bytes);
  if (format === "png") return { bytes, kind: "png" };
  if (format === "jpeg" && readJpegOrientation(bytes) <= 1) return { bytes, kind: "jpeg" };
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new PliegoError("decodeFailed");
  }
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d");
  if (!context) throw new PliegoError("outOfMemory");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
  canvas.width = canvas.height = 0;
  return { bytes: await readBytes(blob), kind: "jpeg" };
}

function Thumb({ file }: { file: File }) {
  const url = useObjectUrl(file);
  return (
    <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
      {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
      {url && <img src={url} alt="" className="size-full object-cover" />}
    </span>
  );
}

export default function ImagesToPdfTool() {
  const t = useTranslations("pdf");
  const tQueue = useTranslations("queue");
  const worker = usePdfWorker();
  const [files, setFiles] = useState<ListedFile[]>([]);
  const [rejected, setRejected] = useState<ErrorCode | null>(null);
  const [options, setOptions] = usePref("images-to-pdf:options", DEFAULTS, shapeOf(DEFAULTS));
  const task = useTask<OutputFile>();

  function build() {
    void task.run(({ signal, onProgress }) =>
      withAbort(worker, signal, async () => {
        const images: PdfImage[] = [];
        for (const [index, item] of files.entries()) {
          if (signal.aborted) throw new PliegoError("canceled");
          images.push(await toPdfImage(item.file));
          onProgress(((index + 1) / files.length) * 0.5);
        }
        const bytes = await worker.api.imagesToPdf(
          transfer(images, images.map((image) => image.bytes.buffer)),
          { pageSize: options.pageSize, orientation: options.orientation, margin: MARGINS[options.margin] },
          proxy((done: number) => onProgress(0.5 + done * 0.5)),
        );
        worker.releaseLater();
        const first = files[0]?.file.name.replace(/\.[^.]+$/, "") ?? "pliego";
        return {
          name: `${files.length === 1 ? first : t("imagesPdfName")}.pdf`,
          blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }),
          detail: <span>{t("pageCount", { count: files.length })}</span>,
        };
      }),
    );
  }

  const change = (next: ListedFile[]) => {
    setFiles(next);
    task.reset();
  };

  return (
    <div className="space-y-6">
      <section aria-label={t("options")} className="space-y-5 rounded-xl border bg-surface p-4 sm:p-5">
        <Choice<PageSize>
          label={t("pageSize")}
          value={options.pageSize}
          onChange={(pageSize) => setOptions({ pageSize })}
          options={[
            { value: "a4", label: "A4" },
            { value: "letter", label: t("letter") },
            { value: "fit", label: t("fitImage") },
          ]}
        />
        {options.pageSize !== "fit" && (
          <Choice<Orientation>
            label={t("orientation")}
            value={options.orientation}
            onChange={(orientation) => setOptions({ orientation })}
            options={[
              { value: "auto", label: t("orientationAuto") },
              { value: "portrait", label: t("portrait") },
              { value: "landscape", label: t("landscape") },
            ]}
          />
        )}
        <Choice<Margin>
          label={t("margin")}
          value={options.margin}
          onChange={(margin) => setOptions({ margin })}
          options={[
            { value: "none", label: t("marginNone") },
            { value: "small", label: t("marginSmall") },
            { value: "large", label: t("marginLarge") },
          ]}
        />
      </section>

      <Dropzone
        accept={ACCEPT}
        fileKind="image"
        formatsLabel="JPG, PNG, WebP, GIF, BMP, AVIF"
        onFiles={(accepted, rejectedFiles) => {
          setRejected(rejectedFiles[0]?.error ?? null);
          change([...files, ...toListed(accepted)]);
        }}
      />
      <ErrorNote error={rejected} />
      <FileOrderList items={files} onChange={change} label={t("imagesInOrder")} renderThumb={(item) => <Thumb file={item.file} />} />
      {files.length > 0 && (
        <Button size="lg" className="w-full sm:w-auto" disabled={task.busy} onClick={build}>
          <FileDown aria-hidden="true" />
          {t("createPdf", { count: files.length })}
        </Button>
      )}
      <TaskStatus state={task.state} onCancel={task.cancel} label={t("creatingPdf")} />
      {task.state.status === "done" && <OutputFiles files={[task.state.result]} zipName={tQueue("zipName")} />}
    </div>
  );
}

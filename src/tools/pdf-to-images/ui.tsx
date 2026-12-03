"use client";

import { useTranslations } from "next-intl";
import { BatchTool } from "@/components/batch-tool/batch-tool";
import { Choice } from "@/components/image-tool/controls";
import { PliegoError } from "@/lib/errors";
import { PDF_ACCEPT, outputName } from "@/lib/pdf/client";
import { canvasToBlob, openPdfJs, renderPage, safeScale } from "@/lib/pdf/pdfjs";
import { shapeOf, usePref } from "@/lib/use-pref";
import { createZip } from "@/lib/zip";
import type { ToolProps } from "@/tools/types";

type ImageFormat = "jpeg" | "png";
const DPI = ["72", "150", "300"] as const;
type Dpi = (typeof DPI)[number];

const DEFAULTS: { format: ImageFormat; dpi: Dpi } = { format: "jpeg", dpi: "150" };

export default function PdfToImagesTool({ preset }: ToolProps) {
  const t = useTranslations("pdf");
  const [stored, setOptions] = usePref("pdf-to-images:options", DEFAULTS, shapeOf(DEFAULTS));
  const options = preset?.to === "png" || preset?.to === "jpeg" ? { ...stored, format: preset.to as ImageFormat } : stored;
  const extension = options.format === "jpeg" ? "jpg" : "png";

  return (
    <BatchTool
      accept={PDF_ACCEPT}
      fileKind="pdf"
      formatsLabel="PDF"
      optionsKey={`${options.format}-${options.dpi}`}
      options={
        <>
          {!preset?.to && (
            <Choice<ImageFormat>
              label={t("imageFormat")}
              value={options.format}
              onChange={(format) => setOptions({ format })}
              options={[
                { value: "jpeg", label: "JPG" },
                { value: "png", label: "PNG" },
              ]}
            />
          )}
          <Choice<Dpi>
            label={t("resolution")}
            value={options.dpi}
            onChange={(dpi) => setOptions({ dpi })}
            options={DPI.map((value) => ({ value, label: `${value} dpi` }))}
            hint={t(`dpiHints.${options.dpi}`)}
          />
        </>
      }
      processor={async (file, { signal, onProgress }) => {
        const doc = await openPdfJs(file);
        try {
          const images: { name: string; blob: Blob }[] = [];
          const digits = String(doc.numPages).length;
          for (let number = 1; number <= doc.numPages; number++) {
            if (signal.aborted) throw new PliegoError("canceled");
            const page = await doc.getPage(number);
            const canvas = await renderPage(page, safeScale(page, Number(options.dpi) / 72), signal);
            page.cleanup();
            const blob = await canvasToBlob(canvas, `image/${options.format}`, 0.9);
            canvas.width = canvas.height = 0;
            images.push({ name: outputName(file.name, `-${String(number).padStart(digits, "0")}`, extension), blob });
            onProgress(number / doc.numPages);
          }
          const [single] = images;
          if (images.length === 1 && single) return single;
          return { name: outputName(file.name, "", "zip"), blob: await createZip(images), note: String(images.length) };
        } finally {
          void doc.loadingTask.destroy();
        }
      }}
      renderDetails={(item) => item.result?.note && <span>{t("imageCount", { count: Number(item.result.note) })}</span>}
    />
  );
}

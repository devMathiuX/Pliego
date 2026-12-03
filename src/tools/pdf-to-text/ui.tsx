"use client";

import { useLocale, useTranslations } from "next-intl";
import { BatchTool } from "@/components/batch-tool/batch-tool";
import { TextPreview } from "@/components/text-preview/text-preview";
import { Link } from "@/i18n/navigation";
import { PDF_ACCEPT, outputName } from "@/lib/pdf/client";
import { extractText, openPdfJs } from "@/lib/pdf/pdfjs";
import { getToolById } from "@/tools/registry";
import type { Locale } from "@/i18n/routing";

export default function PdfToTextTool() {
  const t = useTranslations("pdf");
  const locale = useLocale() as Locale;
  const ocr = getToolById("ocr");

  return (
    <BatchTool
      accept={PDF_ACCEPT}
      fileKind="pdf"
      formatsLabel="PDF"
      selectable
      processor={async (file, { signal, onProgress }) => {
        const doc = await openPdfJs(file);
        try {
          const pages = await extractText(doc, onProgress, signal);
          const text = pages.join("\n\n").trim();
          return {
            name: outputName(file.name, "", "txt"),
            blob: new Blob([text + "\n"], { type: "text/plain;charset=utf-8" }),
            note: text ? undefined : "noText",
          };
        } finally {
          void doc.loadingTask.destroy();
        }
      }}
      renderDetails={(item) =>
        item.result?.note === "noText" && (
          <span className="text-warning-text">
            {t("noText")}{" "}
            {ocr && (
              <Link href={`/${ocr.slug[locale]}`} className="underline">
                {t("tryOcr")}
              </Link>
            )}
          </span>
        )
      }
    >
      {(_queue, selected) => selected?.result && <TextPreview blob={selected.result.blob} title={selected.result.name} />}
    </BatchTool>
  );
}

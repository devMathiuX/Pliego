"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { BatchTool } from "@/components/batch-tool/batch-tool";
import { Field } from "@/components/image-tool/controls";
import { TextPreview } from "@/components/text-preview/text-preview";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PliegoError } from "@/lib/errors";
import { OCR_LANGUAGES, OcrEngine, type OcrLanguage } from "@/lib/ocr/ocr";
import { outputName } from "@/lib/pdf/client";
import { openPdfJs, renderPage, safeScale } from "@/lib/pdf/pdfjs";
import { usePref } from "@/lib/use-pref";

const OCR_ACCEPT = "application/pdf,.pdf,image/jpeg,image/png,image/webp,image/bmp,image/gif,.jpg,.jpeg,.png,.webp,.bmp,.gif";

const isLanguages = (value: unknown): value is OcrLanguage[] =>
  Array.isArray(value) && value.length > 0 && value.every((item) => OCR_LANGUAGES.includes(item));

const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

export default function OcrTool() {
  const t = useTranslations("ocr");
  const [languages, setLanguages] = usePref<OcrLanguage[]>("ocr:languages", ["spa", "eng"], isLanguages);
  const [engine] = useState(() => new OcrEngine());
  useEffect(() => () => void engine.terminate(), [engine]);

  return (
    <BatchTool
      accept={OCR_ACCEPT}
      fileKind="pdf"
      formatsLabel="JPG, PNG, WebP, PDF"
      selectable
      optionsKey={languages.join("+")}
      onIdle={() => void engine.terminate()}
      options={
        <>
          <Field label={t("languages")} id="ocr-languages" hint={t("languagesHint")}>
            <ToggleGroup
              type="multiple"
              aria-labelledby="ocr-languages"
              value={languages}
              onValueChange={(next) => isLanguages(next) && setLanguages(() => next)}
            >
              {OCR_LANGUAGES.map((language) => (
                <ToggleGroupItem key={language} value={language}>
                  {t(`language.${language}`)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </Field>
          <p className="text-xs text-muted-foreground">{t("downloadNote")}</p>
        </>
      }
      processor={async (file, { signal, onProgress }) => {
        let text: string;
        if (isPdf(file)) {
          const doc = await openPdfJs(file);
          try {
            const pages: string[] = [];
            for (let number = 1; number <= doc.numPages; number++) {
              if (signal.aborted) throw new PliegoError("canceled");
              const page = await doc.getPage(number);
              // ~200 dpi is enough for OCR and keeps memory low on phones.
              const canvas = await renderPage(page, safeScale(page, 200 / 72, 12_000_000), signal);
              page.cleanup();
              const base = (number - 1) / doc.numPages;
              pages.push(await engine.recognize(canvas, languages, (progress) => onProgress(base + progress / doc.numPages), signal));
              canvas.width = canvas.height = 0;
            }
            text = pages.join("\n\n");
          } finally {
            void doc.loadingTask.destroy();
          }
        } else {
          text = await engine.recognize(file, languages, onProgress, signal);
        }
        return {
          name: outputName(file.name, "", "txt"),
          blob: new Blob([text.trim() + "\n"], { type: "text/plain;charset=utf-8" }),
          note: text.trim() ? undefined : "noText",
        };
      }}
      renderDetails={(item) => item.result?.note === "noText" && <span className="text-warning-text">{t("noText")}</span>}
    >
      {(_queue, selected) => selected?.result && <TextPreview blob={selected.result.blob} title={selected.result.name} />}
    </BatchTool>
  );
}

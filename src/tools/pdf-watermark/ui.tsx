"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { BatchTool } from "@/components/batch-tool/batch-tool";
import { RangeField } from "@/components/image-tool/controls";
import { Input } from "@/components/ui/input";
import { PDF_ACCEPT, outputName, readBytes, usePdfWorker, withAbort } from "@/lib/pdf/client";
import type { PdfWatermark } from "@/lib/pdf/ops";
import { shapeOf, usePref } from "@/lib/use-pref";

const DEFAULTS: PdfWatermark = { text: "", size: 0.08, opacity: 0.25, color: "#dc2626", rotation: 45, tile: false };

export default function PdfWatermarkTool() {
  const t = useTranslations("pdf");
  const tImage = useTranslations("imageTool");
  const worker = usePdfWorker();
  const textId = useId();
  const colorId = useId();
  const tileId = useId();
  const [options, setOptions] = usePref("pdf-watermark:options", DEFAULTS, shapeOf(DEFAULTS));
  const ready = options.text.trim().length > 0;

  return (
    <BatchTool
      accept={PDF_ACCEPT}
      fileKind="pdf"
      formatsLabel="PDF"
      autoStart={false}
      canStart={ready}
      startLabel={(count) => (ready ? t("watermarkCount", { count }) : tImage("watermarkMissing"))}
      onIdle={() => worker.releaseLater()}
      options={
        <>
          <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
            <div className="space-y-2">
              <label htmlFor={textId} className="text-sm font-medium">
                {tImage("text")}
              </label>
              <Input
                id={textId}
                value={options.text}
                maxLength={80}
                placeholder={t("watermarkPlaceholder")}
                onChange={(event) => setOptions({ text: event.target.value })}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor={colorId} className="text-sm font-medium">
                {tImage("color")}
              </label>
              <input
                id={colorId}
                type="color"
                value={options.color}
                onChange={(event) => setOptions({ color: event.target.value })}
                className="block h-11 w-20 cursor-pointer rounded-lg border border-input bg-surface p-1"
              />
            </div>
          </div>
          <div className="grid gap-5 sm:grid-cols-3">
            <RangeField label={tImage("size")} value={Math.round(options.size * 100)} min={2} max={30} onChange={(value) => setOptions({ size: value / 100 })} display={`${Math.round(options.size * 100)}%`} />
            <RangeField label={tImage("opacity")} value={Math.round(options.opacity * 100)} min={5} max={100} step={5} onChange={(value) => setOptions({ opacity: value / 100 })} display={`${Math.round(options.opacity * 100)}%`} />
            <RangeField label={tImage("rotation")} value={options.rotation} min={-90} max={90} step={15} onChange={(value) => setOptions({ rotation: value })} display={`${options.rotation}°`} />
          </div>
          <label htmlFor={tileId} className="flex min-h-11 items-center gap-3 text-sm">
            <input id={tileId} type="checkbox" checked={options.tile} onChange={(event) => setOptions({ tile: event.target.checked })} className="size-5 accent-primary" />
            {t("tileWatermark")}
          </label>
          <p className="text-xs text-muted-foreground">{t("watermarkFontHint")}</p>
        </>
      }
      processor={(file, { signal }) =>
        withAbort(worker, signal, async () => {
          const bytes = await worker.api.watermark(await readBytes(file), options);
          return { name: outputName(file.name, t("watermarkSuffix")), blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }) };
        })
      }
    />
  );
}

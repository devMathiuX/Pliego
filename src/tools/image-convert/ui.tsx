"use client";

import { useTranslations } from "next-intl";
import type { ToolProps } from "@/tools/types";
import { Field, FormatChoiceField, QualityField } from "@/components/image-tool/controls";
import { ImageBatchTool } from "@/components/image-tool/image-batch-tool";
import { ALL_IMAGES_ACCEPT, FORMAT_INFO, OUTPUT_FORMATS, type OutputFormat } from "@/lib/image/formats";
import { ICO_SIZES } from "@/lib/image/ico";
import { shapeOf, usePref } from "@/lib/use-pref";

interface Options {
  format: string;
  quality: number;
  background: string;
}
const DEFAULTS: Options = { format: "png", quality: 85, background: "#ffffff" };

const isOutput = (value: string): value is OutputFormat => (OUTPUT_FORMATS as readonly string[]).includes(value);

/**
 * Image converter. Presets (from the registry) fix the output format for pages like
 * "JPG to PNG" or "Favicon generator"; the generic page lets people choose.
 */
export default function ImageConvertTool({ preset }: ToolProps) {
  const t = useTranslations("imageTool");
  const fixed = preset?.to && isOutput(preset.to) ? preset.to : null;
  const [stored, setOptions] = usePref("image-convert:options", DEFAULTS, shapeOf(DEFAULTS));
  const format: OutputFormat = fixed ?? (isOutput(stored.format) ? stored.format : "png");
  const lossy = FORMAT_INFO[format].lossy;

  return (
    <ImageBatchTool
      accept={ALL_IMAGES_ACCEPT}
      formatsLabel="JPG, PNG, WebP, AVIF, HEIC, GIF, SVG"
      optionsKey={JSON.stringify({ ...stored, format })}
      compare="none"
      getJob={() => ({ steps: [], format, quality: stored.quality, background: stored.background })}
      options={
        <>
          {fixed ? (
            <p className="text-sm">
              {t("convertTo")} <strong className="font-mono">{FORMAT_INFO[fixed].label}</strong>
            </p>
          ) : (
            <FormatChoiceField
              value={format}
              onChange={(next) => setOptions({ format: next })}
              formats={OUTPUT_FORMATS}
              includeOriginal={false}
            />
          )}
          {format === "ico" && <p className="text-xs text-muted-foreground">{t("icoHint", { sizes: ICO_SIZES.join(", ") })}</p>}
          {lossy && <QualityField value={stored.quality} onChange={(quality) => setOptions({ quality })} lossless={false} />}
          {!FORMAT_INFO[format].alpha && (
            <Field label={t("background")} id="convert-background" hint={t("backgroundHint")}>
              <input
                type="color"
                aria-labelledby="convert-background"
                value={stored.background}
                onChange={(event) => setOptions({ background: event.target.value })}
                className="h-11 w-16 cursor-pointer rounded-lg border bg-surface p-1"
              />
            </Field>
          )}
        </>
      }
    />
  );
}

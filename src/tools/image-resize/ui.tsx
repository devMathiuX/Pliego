"use client";

import { useTranslations } from "next-intl";
import { Choice, FormatChoiceField, NumberField, RangeField } from "@/components/image-tool/controls";
import { ImageBatchTool } from "@/components/image-tool/image-batch-tool";
import { RASTER_ACCEPT, type FormatChoice } from "@/lib/image/formats";
import type { ResizeSpec } from "@/lib/image/geometry";
import { shapeOf, usePref } from "@/lib/use-pref";

interface Options {
  mode: "percent" | "pixels";
  percent: number;
  width: number;
  height: number;
  keepAspect: boolean;
  format: FormatChoice;
}
const DEFAULTS: Options = { mode: "percent", percent: 50, width: 1920, height: 0, keepAspect: true, format: "original" };

export default function ImageResizeTool() {
  const t = useTranslations("imageTool");
  const [options, setOptions] = usePref("image-resize:options", DEFAULTS, shapeOf(DEFAULTS));

  const spec: ResizeSpec =
    options.mode === "percent"
      ? { mode: "percent", percent: options.percent }
      : {
          mode: "pixels",
          width: options.width || undefined,
          height: options.height || undefined,
          keepAspect: options.keepAspect,
        };

  return (
    <ImageBatchTool
      accept={RASTER_ACCEPT}
      formatsLabel="JPG, PNG, WebP, AVIF, HEIC, GIF"
      optionsKey={JSON.stringify(options)}
      suffix="-resized"
      compare="size"
      getJob={() => ({ steps: [{ type: "resize", spec }], format: options.format, quality: 90 })}
      options={
        <>
          <Choice
            label={t("resizeBy")}
            value={options.mode}
            onChange={(mode) => setOptions({ mode })}
            options={[
              { value: "percent", label: t("percent") },
              { value: "pixels", label: t("pixels") },
            ]}
          />
          {options.mode === "percent" ? (
            <RangeField
              label={t("scale")}
              value={options.percent}
              min={5}
              max={200}
              step={5}
              display={`${options.percent}%`}
              onChange={(percent) => setOptions({ percent })}
            />
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-4">
                <NumberField
                  label={t("width")}
                  value={options.width || null}
                  onChange={(width) => setOptions({ width: width ?? 0 })}
                  suffix="px"
                  placeholder={t("auto")}
                />
                <NumberField
                  label={t("height")}
                  value={options.height || null}
                  onChange={(height) => setOptions({ height: height ?? 0 })}
                  suffix="px"
                  placeholder={t("auto")}
                />
              </div>
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={options.keepAspect}
                  onChange={(event) => setOptions({ keepAspect: event.target.checked })}
                  className="size-5 accent-[var(--primary)]"
                />
                {t("keepAspect")}
              </label>
              <p className="text-xs text-muted-foreground">{t("pixelsHint")}</p>
            </div>
          )}
          <FormatChoiceField
            value={options.format}
            onChange={(format) => setOptions({ format })}
            formats={["jpeg", "webp", "avif", "png"]}
          />
        </>
      }
    />
  );
}

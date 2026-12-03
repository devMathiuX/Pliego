"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Choice, Field, FormatChoiceField, PositionField, RangeField } from "@/components/image-tool/controls";
import { ImageBatchTool } from "@/components/image-tool/image-batch-tool";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { readImageBytes } from "@/lib/image/client";
import { ALL_IMAGES_ACCEPT, RASTER_ACCEPT, type FormatChoice } from "@/lib/image/formats";
import type { Position } from "@/lib/image/geometry";
import { shapeOf, usePref } from "@/lib/use-pref";

interface Options {
  kind: "text" | "image";
  text: string;
  color: string;
  position: Position;
  opacity: number;
  rotation: number;
  scale: number;
  tile: boolean;
  format: FormatChoice;
}
const DEFAULTS: Options = {
  kind: "text",
  text: "© ",
  color: "#ffffff",
  position: "bottom-right",
  opacity: 60,
  rotation: 0,
  scale: 30,
  tile: false,
  format: "original",
};

export default function ImageWatermarkTool() {
  const t = useTranslations("imageTool");
  const [options, setOptions] = usePref("image-watermark:options", DEFAULTS, shapeOf(DEFAULTS));
  // The logo itself is not remembered: only options are stored, never files.
  const [logo, setLogo] = useState<{ name: string; bytes: ArrayBuffer } | null>(null);

  const ready = options.kind === "text" ? options.text.trim().length > 0 : logo !== null;

  return (
    <ImageBatchTool
      accept={RASTER_ACCEPT}
      formatsLabel="JPG, PNG, WebP, AVIF, HEIC"
      optionsKey={JSON.stringify({ ...options, logo: logo?.name })}
      suffix="-watermark"
      compare="visual"
      autoStart={false}
      startLabel={ready ? undefined : t("watermarkMissing")}
      canStart={ready}
      getJob={() => ({
        steps: [
          {
            type: "watermark",
            spec: {
              kind: options.kind,
              text: options.text,
              color: options.color,
              image: options.kind === "image" ? logo?.bytes.slice(0) : undefined,
              position: options.position,
              opacity: options.opacity / 100,
              rotation: options.rotation,
              scale: options.scale / 100,
              tile: options.tile,
            },
          },
        ],
        format: options.format,
        quality: 90,
      })}
      options={
        <>
          <Choice
            label={t("watermarkKind")}
            value={options.kind}
            onChange={(kind) => setOptions({ kind })}
            options={[
              { value: "text", label: t("watermarkText") },
              { value: "image", label: t("watermarkImage") },
            ]}
          />
          {options.kind === "text" ? (
            <div className="flex flex-wrap items-end gap-3">
              <label className="block min-w-0 flex-1 space-y-2">
                <span className="text-sm font-medium">{t("text")}</span>
                <Input
                  value={options.text}
                  maxLength={120}
                  onChange={(event) => setOptions({ text: event.target.value })}
                />
              </label>
              <Field label={t("color")} id="wm-color">
                <input
                  type="color"
                  aria-labelledby="wm-color"
                  value={options.color}
                  onChange={(event) => setOptions({ color: event.target.value })}
                  className="h-11 w-16 cursor-pointer rounded-lg border bg-surface p-1"
                />
              </Field>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" asChild>
                <label className="cursor-pointer">
                  {logo ? t("changeLogo") : t("chooseLogo")}
                  <input
                    type="file"
                    accept={ALL_IMAGES_ACCEPT}
                    className="hidden"
                    onChange={async (event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) setLogo({ name: file.name, bytes: await readImageBytes(file) });
                    }}
                  />
                </label>
              </Button>
              {logo && <span className="truncate text-sm text-muted-foreground">{logo.name}</span>}
            </div>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <PositionField value={options.position} onChange={(position) => setOptions({ position })} />
            <div className="space-y-5">
              <RangeField label={t("size")} value={options.scale} min={5} max={100} display={`${options.scale}%`} onChange={(scale) => setOptions({ scale })} />
              <RangeField label={t("opacity")} value={options.opacity} min={5} max={100} display={`${options.opacity}%`} onChange={(opacity) => setOptions({ opacity })} />
              <RangeField label={t("rotation")} value={options.rotation} min={-90} max={90} display={`${options.rotation}°`} onChange={(rotation) => setOptions({ rotation })} />
            </div>
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={options.tile}
              onChange={(event) => setOptions({ tile: event.target.checked })}
              className="size-5 accent-[var(--primary)]"
            />
            {t("tile")}
          </label>
          <FormatChoiceField value={options.format} onChange={(format) => setOptions({ format })} formats={["jpeg", "webp", "avif", "png"]} />
        </>
      }
    />
  );
}

"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Choice, FormatChoiceField } from "@/components/image-tool/controls";
import { Cropper } from "@/components/image-tool/cropper";
import { ImageBatchTool } from "@/components/image-tool/image-batch-tool";
import { RASTER_ACCEPT, type FormatChoice } from "@/lib/image/formats";
import { centeredCrop, type RelativeRect } from "@/lib/image/geometry";
import { shapeOf, usePref } from "@/lib/use-pref";
import { useObjectUrl } from "@/lib/use-object-url";

const RATIOS = { free: null, "1:1": 1, "4:5": 4 / 5, "16:9": 16 / 9, "9:16": 9 / 16 } as const;
type RatioKey = keyof typeof RATIOS;

interface Options {
  ratio: string;
  format: FormatChoice;
}
const DEFAULTS: Options = { ratio: "1:1", format: "original" };
const FULL: RelativeRect = { x: 0, y: 0, width: 1, height: 1 };

const isRatioKey = (value: string): value is RatioKey => value in RATIOS;

export default function ImageCropTool() {
  const t = useTranslations("imageTool");
  const [options, setOptions] = usePref("image-crop:options", DEFAULTS, shapeOf(DEFAULTS));
  const ratioKey: RatioKey = isRatioKey(options.ratio) ? options.ratio : "1:1";
  const ratio = RATIOS[ratioKey];
  const [rect, setRect] = useState<RelativeRect>(FULL);

  return (
    <ImageBatchTool
      accept={RASTER_ACCEPT}
      formatsLabel="JPG, PNG, WebP, AVIF, GIF"
      optionsKey={JSON.stringify({ ...options, rect })}
      suffix="-cropped"
      compare="none"
      autoStart={false}
      getJob={() => ({ steps: [{ type: "crop", rect, ratio }], format: options.format, quality: 90 })}
      options={
        <>
          <Choice<RatioKey>
            label={t("ratio")}
            value={ratioKey}
            onChange={(next) => setOptions({ ratio: next })}
            options={(Object.keys(RATIOS) as RatioKey[]).map((key) => ({
              value: key,
              label: key === "free" ? t("ratioFree") : key,
            }))}
            hint={t("cropHint")}
          />
          <FormatChoiceField
            value={options.format}
            onChange={(format) => setOptions({ format })}
            formats={["jpeg", "webp", "avif", "png"]}
          />
        </>
      }
    >
      {(queue) => {
        const preview = queue.items.find((item) => item.status === "queued") ?? null;
        return preview ? (
          <CropPreview key={`${preview.id}-${ratioKey}`} file={preview.file} ratio={ratio} rect={rect} onChange={setRect} />
        ) : null;
      }}
    </ImageBatchTool>
  );
}

function CropPreview({
  file,
  ratio,
  rect,
  onChange,
}: {
  file: File;
  ratio: number | null;
  rect: RelativeRect;
  onChange: (rect: RelativeRect) => void;
}) {
  const t = useTranslations("imageTool");
  const url = useObjectUrl(file);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [failed, setFailed] = useState(false);

  // Measure the preview, then start from the largest centered crop at the chosen ratio.
  useEffect(() => {
    if (!url) return;
    const img = new Image();
    img.onload = () => {
      const natural = { width: img.naturalWidth, height: img.naturalHeight };
      setSize(natural);
      onChange(ratio ? centeredCrop(natural, ratio) : { x: 0.1, y: 0.1, width: 0.8, height: 0.8 });
    };
    img.onerror = () => setFailed(true);
    img.src = url;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run only for a new file or ratio (keyed by parent)
  }, [url]);

  if (failed) return <p className="text-sm text-muted-foreground">{t("cropNoPreview")}</p>;
  if (!url || !size) return null;
  return (
    <section aria-label={t("cropPreview")} className="space-y-2">
      <Cropper src={url} ratio={ratio} value={rect} onChange={onChange} naturalSize={size} label={t("cropArea")} />
      <p className="text-center text-xs text-muted-foreground">{t("cropBatchHint")}</p>
    </section>
  );
}

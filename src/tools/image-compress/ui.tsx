"use client";

import { FormatChoiceField, QualityField } from "@/components/image-tool/controls";
import { ImageBatchTool } from "@/components/image-tool/image-batch-tool";
import { RASTER_ACCEPT, type FormatChoice } from "@/lib/image/formats";
import { shapeOf, usePref } from "@/lib/use-pref";

interface Options {
  format: FormatChoice;
  quality: number;
}
const DEFAULTS: Options = { format: "original", quality: 75 };

export default function ImageCompressTool() {
  const [options, setOptions] = usePref("image-compress:options", DEFAULTS, shapeOf(DEFAULTS));

  return (
    <ImageBatchTool
      accept={RASTER_ACCEPT}
      formatsLabel="JPG, PNG, WebP, AVIF, HEIC, GIF"
      optionsKey={JSON.stringify(options)}
      getJob={() => ({ steps: [], format: options.format, quality: options.quality, keepOriginalIfLarger: true })}
      options={
        <>
          <FormatChoiceField
            value={options.format}
            onChange={(format) => setOptions({ format })}
            formats={["jpeg", "webp", "avif", "png"]}
          />
          <QualityField
            value={options.quality}
            onChange={(quality) => setOptions({ quality })}
            lossless={options.format === "png"}
          />
        </>
      }
    />
  );
}

"use client";

import { useTranslations } from "next-intl";
import { BatchTool } from "@/components/batch-tool/batch-tool";
import { Choice, RangeField } from "@/components/image-tool/controls";
import { EngineNote } from "@/components/media/engine-note";
import { COMPRESS_PRESETS, MEDIA_MIME, compressVideoArgs, mediaName, type CompressPreset, type CompressSettings } from "@/lib/media/commands";
import { VIDEO_ACCEPT, toBlob, useMediaEngine } from "@/lib/media/client";
import { shapeOf, usePref } from "@/lib/use-pref";

const DEFAULTS = { preset: "whatsapp" as CompressPreset, crf: 28, height: "720" };
const HEIGHTS = ["original", "1080", "720", "480"] as const;

export default function VideoCompressTool() {
  const t = useTranslations("media");
  const engine = useMediaEngine();
  const [options, setOptions] = usePref("video-compress:options", DEFAULTS, shapeOf(DEFAULTS));
  const settings: CompressSettings = {
    preset: options.preset,
    crf: options.crf,
    maxHeight: options.height === "original" ? null : Number(options.height),
  };

  return (
    <BatchTool
      accept={VIDEO_ACCEPT}
      fileKind="video"
      formatsLabel="MP4, MOV, WebM, MKV, AVI"
      showSaved
      optionsKey={JSON.stringify(settings)}
      onIdle={() => engine.terminate()}
      options={
        <>
          <Choice<CompressPreset>
            label={t("preset")}
            value={options.preset}
            onChange={(preset) => setOptions({ preset })}
            options={[...COMPRESS_PRESETS, "custom" as const].map((value) => ({ value, label: t(`presets.${value}`) }))}
            hint={t(`presetHints.${options.preset}`)}
          />
          {options.preset === "custom" && (
            <div className="grid gap-5 sm:grid-cols-2">
              <RangeField
                label={t("crf")}
                value={options.crf}
                min={18}
                max={36}
                onChange={(crf) => setOptions({ crf })}
                display={String(options.crf)}
                hint={t("crfHint")}
              />
              <Choice<(typeof HEIGHTS)[number]>
                label={t("maxHeight")}
                value={(HEIGHTS as readonly string[]).includes(options.height) ? (options.height as (typeof HEIGHTS)[number]) : "original"}
                onChange={(height) => setOptions({ height })}
                options={HEIGHTS.map((value) => ({ value, label: value === "original" ? t("original") : `${value}p` }))}
              />
            </div>
          )}
          <EngineNote />
        </>
      }
      processor={async (file, { signal, onProgress }) => {
        const bytes = await engine.run(file, (input, output) => compressVideoArgs(input, output, settings), "mp4", { signal, onProgress });
        if (bytes.length >= file.size) return { name: file.name, blob: file, note: "keptOriginal" };
        return { name: mediaName(file.name, "mp4", t("compressedSuffix")), blob: toBlob(bytes, MEDIA_MIME.mp4) };
      }}
      renderDetails={(item) => item.result?.note === "keptOriginal" && <span>{t("alreadySmall")}</span>}
    />
  );
}

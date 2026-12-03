"use client";

import { useTranslations } from "next-intl";
import { BatchTool } from "@/components/batch-tool/batch-tool";
import { Choice } from "@/components/image-tool/controls";
import { EngineNote } from "@/components/media/engine-note";
import { MEDIA_MIME, VIDEO_FORMATS, convertVideoArgs, mediaName, type VideoFormat } from "@/lib/media/commands";
import { VIDEO_ACCEPT, toBlob, useMediaEngine } from "@/lib/media/client";
import { usePref } from "@/lib/use-pref";

const isFormat = (value: unknown): value is VideoFormat => VIDEO_FORMATS.includes(value as VideoFormat);

export default function VideoConvertTool() {
  const t = useTranslations("media");
  const engine = useMediaEngine();
  const [format, setFormat] = usePref<VideoFormat>("video-convert:to", "mp4", isFormat);

  return (
    <BatchTool
      accept={VIDEO_ACCEPT}
      fileKind="video"
      formatsLabel="MP4, MOV, WebM, MKV, AVI"
      optionsKey={format}
      onIdle={() => engine.terminate()}
      options={
        <>
          <Choice<VideoFormat>
            label={t("convertTo")}
            value={format}
            onChange={setFormat}
            options={VIDEO_FORMATS.map((value) => ({ value, label: value.toUpperCase() }))}
            hint={t(`videoHints.${format}`)}
          />
          <EngineNote />
        </>
      }
      processor={async (file, { signal, onProgress }) => {
        const bytes = await engine.run(file, (input, output) => convertVideoArgs(input, output, format), format, { signal, onProgress });
        return { name: mediaName(file.name, format), blob: toBlob(bytes, MEDIA_MIME[format]) };
      }}
    />
  );
}

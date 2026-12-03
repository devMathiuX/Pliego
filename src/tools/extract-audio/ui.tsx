"use client";

import { useTranslations } from "next-intl";
import { BatchTool } from "@/components/batch-tool/batch-tool";
import { Choice } from "@/components/image-tool/controls";
import { EngineNote } from "@/components/media/engine-note";
import { PliegoError } from "@/lib/errors";
import { MEDIA_MIME, extractAudioArgs, mediaName, type AudioFormat } from "@/lib/media/commands";
import { VIDEO_ACCEPT, toBlob, useMediaEngine } from "@/lib/media/client";
import { usePref } from "@/lib/use-pref";

const FORMATS = ["m4a", "mp3", "wav"] as const;
type Format = (typeof FORMATS)[number];
const isFormat = (value: unknown): value is Format => FORMATS.includes(value as Format);

export default function ExtractAudioTool() {
  const t = useTranslations("media");
  const engine = useMediaEngine();
  const [format, setFormat] = usePref<Format>("extract-audio:to", "mp3", isFormat);

  return (
    <BatchTool
      accept={VIDEO_ACCEPT}
      fileKind="video"
      formatsLabel="MP4, MOV, WebM, MKV, AVI"
      optionsKey={format}
      onIdle={() => engine.terminate()}
      options={
        <>
          <Choice<Format>
            label={t("audioFormat")}
            value={format}
            onChange={setFormat}
            options={FORMATS.map((value) => ({ value, label: value.toUpperCase() }))}
            hint={t(`extractHints.${format}`)}
          />
          <EngineNote />
        </>
      }
      processor={async (file, { signal, onProgress }) => {
        const run = (copy: boolean) =>
          engine.run(file, (input, output) => extractAudioArgs(input, output, format as AudioFormat, copy), format, { signal, onProgress });
        let bytes: Uint8Array;
        if (format === "m4a") {
          // Most phone videos carry AAC audio: copy it as is. Other codecs are re-encoded.
          try {
            bytes = await run(true);
          } catch (error) {
            if (signal.aborted || (error instanceof PliegoError && error.code === "noAudio")) throw error;
            bytes = await run(false);
          }
        } else {
          bytes = await run(false);
        }
        return { name: mediaName(file.name, format), blob: toBlob(bytes, MEDIA_MIME[format]) };
      }}
    />
  );
}

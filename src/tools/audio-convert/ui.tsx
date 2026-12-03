"use client";

import { useTranslations } from "next-intl";
import { BatchTool } from "@/components/batch-tool/batch-tool";
import { Choice } from "@/components/image-tool/controls";
import { EngineNote } from "@/components/media/engine-note";
import { AUDIO_FORMATS, MEDIA_MIME, convertAudioArgs, mediaName, type AudioFormat } from "@/lib/media/commands";
import { AUDIO_ACCEPT, toBlob, useMediaEngine } from "@/lib/media/client";
import { usePref } from "@/lib/use-pref";

const isFormat = (value: unknown): value is AudioFormat => AUDIO_FORMATS.includes(value as AudioFormat);

export default function AudioConvertTool() {
  const t = useTranslations("media");
  const engine = useMediaEngine();
  const [format, setFormat] = usePref<AudioFormat>("audio-convert:to", "mp3", isFormat);

  return (
    <BatchTool
      accept={AUDIO_ACCEPT}
      fileKind="audio"
      formatsLabel="MP3, M4A, WAV, OGG, FLAC, OPUS"
      optionsKey={format}
      onIdle={() => engine.terminate()}
      options={
        <>
          <Choice<AudioFormat>
            label={t("convertTo")}
            value={format}
            onChange={setFormat}
            options={AUDIO_FORMATS.map((value) => ({ value, label: value.toUpperCase() }))}
            hint={t(`audioHints.${format}`)}
          />
          <EngineNote />
        </>
      }
      processor={async (file, { signal, onProgress }) => {
        const bytes = await engine.run(file, (input, output) => convertAudioArgs(input, output, format), format, { signal, onProgress });
        return { name: mediaName(file.name, format), blob: toBlob(bytes, MEDIA_MIME[format]) };
      }}
    />
  );
}

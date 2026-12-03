"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Eraser } from "lucide-react";
import { SingleFile } from "@/components/pdf/single-file";
import { ErrorNote } from "@/components/task/error-note";
import { OutputFiles, type OutputFile } from "@/components/task/output-files";
import { TaskStatus } from "@/components/task/task-status";
import { useTask } from "@/components/task/use-task";
import { Button } from "@/components/ui/button";
import { toErrorCode, type ErrorCode } from "@/lib/errors";
import { formatBytes } from "@/lib/format-bytes";
import { stripMetadataArgs, type MediaInfo } from "@/lib/media/commands";
import { AUDIO_ACCEPT, VIDEO_ACCEPT, toBlob, useMediaEngine } from "@/lib/media/client";

function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const mmss = `${String(minutes).padStart(hours ? 2 : 1, "0")}:${secs.toFixed(1).padStart(4, "0")}`;
  return hours ? `${hours}:${mmss}` : mmss;
}

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="grid grid-cols-[minmax(0,10rem)_1fr] gap-3 px-3 py-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{value}</dd>
    </div>
  );
}

export default function MediaMetadataTool() {
  const t = useTranslations("media");
  const locale = useLocale();
  const engine = useMediaEngine();
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [reading, setReading] = useState(false);
  const task = useTask<OutputFile>();

  useEffect(() => {
    if (!file) return;
    let active = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading starts when a file is chosen
    setReading(true);
    engine
      .probe(file)
      .then((result) => active && setInfo(result))
      .catch((reason: unknown) => active && setError(toErrorCode(reason)))
      .finally(() => active && setReading(false));
    return () => {
      active = false;
    };
  }, [file, engine]);

  const extension = file?.name.split(".").pop()?.toLowerCase() || "mp4";
  const tags = Object.entries(info?.tags ?? {});

  function strip() {
    if (!file) return;
    void task.run(async ({ signal, onProgress }) => {
      const bytes = await engine.run(file, (input, output) => stripMetadataArgs(input, output), extension, { signal, onProgress });
      return { name: file.name.replace(/(\.[^.]+)?$/, `${t("cleanSuffix")}$1`), blob: toBlob(bytes, file.type || "application/octet-stream") };
    });
  }

  return (
    <div className="space-y-6">
      <SingleFile
        file={file}
        onFile={(next) => {
          setFile(next);
          setInfo(null);
          setError(null);
          task.reset();
        }}
        onError={setError}
        accept={`${VIDEO_ACCEPT},${AUDIO_ACCEPT}`}
        fileKind="video"
        formatsLabel="MP4, MOV, WebM, MKV, MP3, M4A, WAV, FLAC"
      />
      <ErrorNote error={error} />
      {reading && (
        <p role="status" className="text-sm text-muted-foreground">
          {t("reading")}
        </p>
      )}

      {info && (
        <section aria-labelledby="media-info" className="space-y-4">
          <h2 id="media-info" className="text-base font-semibold">
            {t("details")}
          </h2>
          <dl className="divide-y rounded-xl border bg-surface">
            <Row label={t("container")} value={info.format} />
            <Row label={t("duration")} value={info.duration !== null ? formatDuration(info.duration) : null} />
            <Row label={t("size")} value={info.size !== null ? formatBytes(info.size, locale) : null} />
            <Row label={t("bitrate")} value={info.bitRate ? `${Math.round(info.bitRate / 1000)} kb/s` : null} />
            {info.streams.map((stream, index) => (
              <Row
                key={index}
                label={t(`stream.${stream.type}`)}
                value={[
                  stream.codec?.toUpperCase(),
                  stream.width && stream.height ? `${stream.width}×${stream.height}` : null,
                  stream.fps ? `${stream.fps} fps` : null,
                  stream.sampleRate ? `${stream.sampleRate / 1000} kHz` : null,
                  stream.channels ? t("channels", { count: stream.channels }) : null,
                  stream.bitRate ? `${Math.round(stream.bitRate / 1000)} kb/s` : null,
                  stream.language,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
            ))}
          </dl>

          <h2 className="text-base font-semibold">{t("tags")}</h2>
          {tags.length > 0 ? (
            <dl className="divide-y rounded-xl border bg-surface">
              {tags.map(([key, value]) => (
                <Row key={key} label={t.has(`tagNames.${key}`) ? t(`tagNames.${key}`) : key} value={value} />
              ))}
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">{t("noTags")}</p>
          )}
          {tags.some(([key]) => key === "location" || key.startsWith("com.apple.quicktime.location")) && (
            <p className="rounded-xl border border-warning/40 p-3 text-sm text-warning-text">{t("hasLocation")}</p>
          )}

          <Button size="lg" variant={tags.length > 0 ? "default" : "outline"} className="w-full sm:w-auto" disabled={task.busy} onClick={strip}>
            <Eraser aria-hidden="true" />
            {t("removeMetadata")}
          </Button>
          <p className="text-xs text-muted-foreground">{t("removeHint")}</p>
        </section>
      )}

      <TaskStatus state={task.state} onCancel={task.cancel} label={t("removing")} />
      {task.state.status === "done" && <OutputFiles files={[task.state.result]} zipName={task.state.result.name} />}
    </div>
  );
}

"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Clapperboard, Timer } from "lucide-react";
import { Choice, RangeField } from "@/components/image-tool/controls";
import { EngineNote } from "@/components/media/engine-note";
import { SingleFile } from "@/components/pdf/single-file";
import { ErrorNote } from "@/components/task/error-note";
import { OutputFiles, type OutputFile } from "@/components/task/output-files";
import { TaskStatus } from "@/components/task/task-status";
import { useTask } from "@/components/task/use-task";
import { Button } from "@/components/ui/button";
import type { ErrorCode } from "@/lib/errors";
import { MEDIA_MIME, gifArgs, mediaName } from "@/lib/media/commands";
import { VIDEO_ACCEPT, toBlob, useMediaEngine } from "@/lib/media/client";
import { useObjectUrl } from "@/lib/use-object-url";
import { shapeOf, usePref } from "@/lib/use-pref";

const DEFAULTS = { fps: "12", width: "480" };
const MAX_SECONDS = 15;

const seconds = (value: number) => `${value.toFixed(1)} s`;

export default function VideoToGifTool() {
  const t = useTranslations("media");
  const engine = useMediaEngine();
  const video = useRef<HTMLVideoElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [inputError, setInputError] = useState<ErrorCode | null>(null);
  const [videoLength, setVideoLength] = useState(0);
  const [start, setStart] = useState(0);
  const [length, setLength] = useState(4);
  const [options, setOptions] = usePref("video-to-gif:options", DEFAULTS, shapeOf(DEFAULTS));
  const url = useObjectUrl(file);
  const task = useTask<OutputFile>();
  const gifUrl = useObjectUrl(task.state.status === "done" ? task.state.result.blob : null);

  const maxStart = Math.max(0, videoLength - 0.5);
  const maxLength = Math.max(0.5, Math.min(MAX_SECONDS, videoLength - start || MAX_SECONDS));

  function create() {
    if (!file) return;
    const settings = { start, duration: Math.min(length, maxLength), fps: Number(options.fps), width: Number(options.width) };
    void task.run(async ({ signal, onProgress }) => {
      const bytes = await engine.run(file, (input, output) => gifArgs(input, output, settings), "gif", {
        signal,
        onProgress,
        duration: settings.duration,
      });
      return { name: mediaName(file.name, "gif"), blob: toBlob(bytes, MEDIA_MIME.gif) };
    });
  }

  return (
    <div className="space-y-6">
      <SingleFile
        file={file}
        onFile={(next) => {
          setFile(next);
          setInputError(null);
          setStart(0);
          setVideoLength(0);
          task.reset();
        }}
        onError={setInputError}
        accept={VIDEO_ACCEPT}
        fileKind="video"
        formatsLabel="MP4, MOV, WebM, MKV"
      />
      <ErrorNote error={inputError} />

      {file && url && (
        <>
          <video
            ref={video}
            src={url}
            controls
            muted
            playsInline
            preload="metadata"
            onLoadedMetadata={(event) => {
              const duration = event.currentTarget.duration;
              if (Number.isFinite(duration)) {
                setVideoLength(duration);
                setLength((current) => Math.min(current, duration));
              }
            }}
            className="max-h-80 w-full rounded-xl border bg-black"
            aria-label={t("videoPreview")}
          />
          <section aria-label={t("options")} className="space-y-5 rounded-xl border bg-surface p-4 sm:p-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <RangeField
                  label={t("start")}
                  value={Math.round(start * 10)}
                  min={0}
                  max={Math.max(1, Math.round(maxStart * 10))}
                  onChange={(value) => {
                    setStart(value / 10);
                    if (video.current) video.current.currentTime = value / 10;
                  }}
                  display={seconds(start)}
                  disabled={videoLength === 0}
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => video.current && setStart(Math.min(maxStart, Math.round(video.current.currentTime * 10) / 10))}
                >
                  <Timer aria-hidden="true" />
                  {t("useCurrentTime")}
                </Button>
              </div>
              <RangeField
                label={t("length")}
                value={Math.round(Math.min(length, maxLength) * 10)}
                min={5}
                max={Math.max(5, Math.round(maxLength * 10))}
                onChange={(value) => setLength(value / 10)}
                display={seconds(Math.min(length, maxLength))}
                hint={t("lengthHint", { max: MAX_SECONDS })}
              />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <Choice label={t("fps")} value={options.fps} onChange={(fps) => setOptions({ fps })} options={["8", "12", "15", "20"].map((value) => ({ value, label: value }))} hint={t("fpsHint")} />
              <Choice label={t("width")} value={options.width} onChange={(width) => setOptions({ width })} options={["320", "480", "640"].map((value) => ({ value, label: `${value} px` }))} />
            </div>
            <EngineNote />
          </section>
          <Button size="lg" className="w-full sm:w-auto" disabled={task.busy || videoLength === 0} onClick={create}>
            <Clapperboard aria-hidden="true" />
            {t("createGif")}
          </Button>
        </>
      )}

      <TaskStatus state={task.state} onCancel={task.cancel} label={t("creatingGif")} />
      {task.state.status === "done" && (
        <>
          <OutputFiles files={[task.state.result]} zipName={task.state.result.name} />
          {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
          {gifUrl && <img src={gifUrl} alt={t("gifPreview")} className="max-w-full rounded-xl border" />}
        </>
      )}
    </div>
  );
}

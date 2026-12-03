"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Flag, FlagOff, Pause, Play, Scissors } from "lucide-react";
import { Choice } from "@/components/image-tool/controls";
import { CropFrame, CropOverlay } from "@/components/image-tool/cropper";
import { EngineNote } from "@/components/media/engine-note";
import { Timeline } from "@/components/media/timeline";
import { SingleFile } from "@/components/pdf/single-file";
import { ErrorNote } from "@/components/task/error-note";
import { OutputFiles, type OutputFile } from "@/components/task/output-files";
import { TaskStatus } from "@/components/task/task-status";
import { useTask } from "@/components/task/use-task";
import { Button } from "@/components/ui/button";
import type { ErrorCode } from "@/lib/errors";
import { centeredCrop, type RelativeRect, type Size } from "@/lib/image/geometry";
import {
  MEDIA_MIME,
  VIDEO_ROTATIONS,
  changesFrame,
  copyExtension,
  editVideoArgs,
  formatClock,
  mediaName,
  planVideoEdit,
  type VideoEditSettings,
  type VideoRotation,
} from "@/lib/media/commands";
import { VIDEO_ACCEPT, toBlob, useMediaEngine } from "@/lib/media/client";
import { videoThumbnails } from "@/lib/media/thumbnails";
import { useObjectUrl } from "@/lib/use-object-url";
import { shapeOf, usePref } from "@/lib/use-pref";

const RATIOS = { original: null, free: null, "16:9": 16 / 9, "9:16": 9 / 16, "1:1": 1, "4:5": 4 / 5 } as const;
type RatioKey = keyof typeof RATIOS;
const SIZES = ["original", "1080", "720", "480"] as const;
type SizeKey = (typeof SIZES)[number];

const DEFAULTS = { ratio: "original", size: "original", rotate: "0", flip: false, mute: false, mode: "exact" };
const THUMBNAILS = 10;
const MIN_LENGTH = 0.5;

const isRatio = (value: string): value is RatioKey => value in RATIOS;
const isSize = (value: string): value is SizeKey => (SIZES as readonly string[]).includes(value);

interface VideoMeta extends Size {
  duration: number;
}

function initialRect(meta: Size, ratio: RatioKey): RelativeRect {
  const value = RATIOS[ratio];
  return value ? centeredCrop(meta, value) : { x: 0.1, y: 0.1, width: 0.8, height: 0.8 };
}

export default function VideoTrimTool() {
  const t = useTranslations("media.trim");
  const tMedia = useTranslations("media");
  const engine = useMediaEngine();
  const video = useRef<HTMLVideoElement>(null);
  const flipId = useId();
  const muteId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [inputError, setInputError] = useState<ErrorCode | null>(null);
  const [meta, setMeta] = useState<VideoMeta | null>(null);
  /** False when the browser can't show the video: ffmpeg still reads it, without a preview. */
  const [playable, setPlayable] = useState(true);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [thumbnails, setThumbnails] = useState<(string | undefined)[]>([]);
  const [rect, setRect] = useState<RelativeRect>({ x: 0, y: 0, width: 1, height: 1 });
  const [options, setOptions] = usePref("video-trim:options", DEFAULTS, shapeOf(DEFAULTS));
  const url = useObjectUrl(file);
  const task = useTask<OutputFile>();
  const resultUrl = useObjectUrl(task.state.status === "done" ? task.state.result.blob : null);

  const ratioKey: RatioKey = isRatio(options.ratio) && (playable || options.ratio !== "free") ? options.ratio : "original";
  const sizeKey: SizeKey = isSize(options.size) ? options.size : "original";
  const rotate = (VIDEO_ROTATIONS as readonly number[]).includes(Number(options.rotate)) ? (Number(options.rotate) as VideoRotation) : 0;
  const cropping = ratioKey !== "original";

  // Frames for the timeline, once per video.
  useEffect(() => {
    if (!url || !playable || !meta) return;
    const controller = new AbortController();
    void videoThumbnails(url, THUMBNAILS, 56, controller.signal, (index, frame) =>
      setThumbnails((previous) => {
        const next = previous.length ? [...previous] : Array<string | undefined>(THUMBNAILS).fill(undefined);
        next[index] = frame;
        return next;
      }),
    );
    return () => controller.abort();
  }, [url, playable, meta]);

  // Follows the playhead smoothly while playing and stops at the end of the selection.
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const element = video.current;
      if (!element) return;
      if (element.currentTime >= end) {
        element.pause();
        element.currentTime = start;
      }
      setCurrent(element.currentTime);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, start, end]);

  function reset(next: File | null) {
    setFile(next);
    setInputError(null);
    setMeta(null);
    setPlayable(true);
    setStart(0);
    setEnd(0);
    setCurrent(0);
    setPlaying(false);
    setThumbnails([]);
    task.reset();
  }

  function loaded(next: VideoMeta) {
    setMeta(next);
    setStart(0);
    setEnd(next.duration);
    setRect(initialRect(next, ratioKey));
  }

  /** The browser can't decode this file (e.g. AVI, or MKV in Safari): ask ffmpeg for its size and length. */
  async function probeInstead(target: File) {
    setPlayable(false);
    try {
      const info = await engine.probe(target);
      const stream = info.streams.find((s) => s.type === "video");
      if (!info.duration || !stream?.width || !stream.height) throw new Error("no video");
      loaded({ duration: info.duration, width: stream.width, height: stream.height });
    } catch {
      setInputError("decodeFailed");
    }
  }

  function seek(time: number) {
    setCurrent(time);
    if (video.current) video.current.currentTime = time;
  }

  function togglePlay() {
    const element = video.current;
    if (!element) return;
    if (!element.paused) return element.pause();
    if (element.currentTime < start || element.currentTime >= end - 0.05) element.currentTime = start;
    void element.play().catch(() => {});
  }

  function setRatio(ratio: RatioKey) {
    setOptions({ ratio });
    if (meta) setRect(initialRect(meta, ratio));
  }

  const settings: VideoEditSettings | null = meta && {
    start,
    end,
    duration: meta.duration,
    source: { width: meta.width, height: meta.height },
    crop: cropping ? rect : null,
    maxShortSide: sizeKey === "original" ? null : Number(sizeKey),
    rotate,
    flip: options.flip,
    mute: options.mute,
    mode: options.mode === "fast" ? "fast" : "exact",
  };
  const reframes = settings ? changesFrame(settings) : false;
  const fast = settings?.mode === "fast" && !reframes;
  const output = settings && planVideoEdit(settings).output;

  function process() {
    if (!file || !settings) return;
    const extension = fast ? copyExtension(file.name) : "mp4";
    const job = { ...settings };
    void task.run(async ({ signal, onProgress }) => {
      const bytes = await engine.run(file, (input, out) => editVideoArgs(input, out, job), extension, {
        signal,
        onProgress,
        duration: job.end - job.start,
      });
      return { name: mediaName(file.name, extension, t("suffix")), blob: toBlob(bytes, MEDIA_MIME[extension]) };
    });
  }

  return (
    <div className="space-y-6">
      <SingleFile
        file={file}
        onFile={reset}
        onError={setInputError}
        accept={VIDEO_ACCEPT}
        fileKind="video"
        formatsLabel="MP4, MOV, WebM, MKV"
      />
      <ErrorNote error={inputError} />

      {file && url && (
        <>
          {playable ? (
            <section aria-label={tMedia("videoPreview")} className="space-y-3">
              <CropFrame>
                <video
                  ref={video}
                  src={url}
                  playsInline
                  preload="auto"
                  onLoadedMetadata={(event) => {
                    const element = event.currentTarget;
                    if (Number.isFinite(element.duration) && element.videoWidth) {
                      loaded({ duration: element.duration, width: element.videoWidth, height: element.videoHeight });
                    } else {
                      void probeInstead(file);
                    }
                  }}
                  onError={() => void probeInstead(file)}
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onSeeked={(event) => setCurrent(event.currentTarget.currentTime)}
                  className="block max-h-[60vh] w-auto max-w-full bg-black"
                />
                {cropping && meta && (
                  <CropOverlay ratio={RATIOS[ratioKey]} value={rect} onChange={setRect} naturalSize={meta} label={t("cropArea")} />
                )}
              </CropFrame>
              {meta && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" onClick={togglePlay}>
                      {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
                      {playing ? t("pause") : t("play")}
                    </Button>
                    <span className="font-mono text-sm text-muted-foreground" aria-live="off">
                      {formatClock(current)} / {formatClock(meta.duration)}
                    </span>
                    <span className="flex-1" />
                    <Button variant="outline" size="sm" onClick={() => setStart(Math.max(0, Math.min(current, end - MIN_LENGTH)))}>
                      <Flag aria-hidden="true" />
                      {t("markStart")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEnd(Math.min(meta.duration, Math.max(current, start + MIN_LENGTH)))}
                    >
                      <FlagOff aria-hidden="true" />
                      {t("markEnd")}
                    </Button>
                  </div>
                  <Timeline
                    duration={meta.duration}
                    start={start}
                    end={end}
                    current={current}
                    thumbnails={thumbnails.length ? thumbnails : Array<undefined>(THUMBNAILS).fill(undefined)}
                    onSeek={seek}
                    onRangeChange={(nextStart, nextEnd, moved) => {
                      setStart(nextStart);
                      setEnd(nextEnd);
                      video.current?.pause();
                      seek(moved === "start" ? nextStart : nextEnd);
                    }}
                  />
                  {cropping && <p className="text-xs text-muted-foreground">{t("cropHint")}</p>}
                </>
              )}
            </section>
          ) : (
            meta && (
              <section aria-label={t("range")} className="space-y-3 rounded-xl border bg-surface p-4 sm:p-5">
                <p className="text-sm text-muted-foreground">{t("noPreview")}</p>
                <Timeline
                  duration={meta.duration}
                  start={start}
                  end={end}
                  current={start}
                  thumbnails={[undefined]}
                  onSeek={() => {}}
                  onRangeChange={(nextStart, nextEnd) => {
                    setStart(nextStart);
                    setEnd(nextEnd);
                  }}
                />
              </section>
            )
          )}

          {meta && (
            <>
              <section aria-label={tMedia("options")} className="space-y-5 rounded-xl border bg-surface p-4 sm:p-5">
                <Choice<RatioKey>
                  label={t("frame")}
                  value={ratioKey}
                  onChange={setRatio}
                  options={(Object.keys(RATIOS) as RatioKey[])
                    .filter((key) => playable || key !== "free")
                    .map((key) => ({ value: key, label: key === "original" || key === "free" ? t(`ratios.${key}`) : key }))}
                  hint={playable ? t("frameHint") : t("frameHintNoPreview")}
                />
                <div className="grid gap-5 sm:grid-cols-2">
                  <Choice<SizeKey>
                    label={t("size")}
                    value={sizeKey}
                    onChange={(size) => setOptions({ size })}
                    options={SIZES.map((value) => ({ value, label: value === "original" ? tMedia("original") : `${value}p` }))}
                    hint={t("sizeHint")}
                  />
                  <Choice<string>
                    label={t("rotate")}
                    value={String(rotate)}
                    onChange={(value) => setOptions({ rotate: value })}
                    options={VIDEO_ROTATIONS.map((value) => ({ value: String(value), label: `${value}°` }))}
                    hint={t("rotateHint")}
                  />
                </div>
                <div className="flex flex-wrap gap-x-6">
                  <label htmlFor={flipId} className="flex min-h-11 items-center gap-3 text-sm">
                    <input id={flipId} type="checkbox" checked={options.flip} onChange={(event) => setOptions({ flip: event.target.checked })} className="size-5 accent-primary" />
                    {t("flip")}
                  </label>
                  <label htmlFor={muteId} className="flex min-h-11 items-center gap-3 text-sm">
                    <input id={muteId} type="checkbox" checked={options.mute} onChange={(event) => setOptions({ mute: event.target.checked })} className="size-5 accent-primary" />
                    {t("mute")}
                  </label>
                </div>
                {reframes ? (
                  <p className="text-xs text-muted-foreground">{t("reencodeNote")}</p>
                ) : (
                  <Choice<"exact" | "fast">
                    label={t("mode")}
                    value={options.mode === "fast" ? "fast" : "exact"}
                    onChange={(mode) => setOptions({ mode })}
                    options={[
                      { value: "exact", label: t("modes.exact") },
                      { value: "fast", label: t("modes.fast") },
                    ]}
                    hint={t(`modeHints.${options.mode === "fast" ? "fast" : "exact"}`)}
                  />
                )}
                {output && (
                  <p className="text-sm">
                    {t("summary", { width: output.width, height: output.height, length: formatClock(end - start) })}
                  </p>
                )}
                <EngineNote />
              </section>
              <Button size="lg" className="w-full sm:w-auto" disabled={task.busy || end - start < 0.1} onClick={process}>
                <Scissors aria-hidden="true" />
                {t("action")}
              </Button>
            </>
          )}
        </>
      )}

      <TaskStatus state={task.state} onCancel={task.cancel} label={t("working")} />
      {task.state.status === "done" && (
        <>
          <OutputFiles files={[task.state.result]} zipName={task.state.result.name} />
          {resultUrl && (
            <video src={resultUrl} controls playsInline className="max-h-80 w-full rounded-xl border bg-black" aria-label={t("resultPreview")} />
          )}
        </>
      )}
    </div>
  );
}

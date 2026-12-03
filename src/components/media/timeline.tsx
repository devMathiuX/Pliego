"use client";

/* eslint-disable @next/next/no-img-element -- local data: thumbnails */

import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { useTranslations } from "next-intl";
import { Slider } from "@/components/ui/slider";
import { formatClock } from "@/lib/media/commands";

const MIN_LENGTH = 0.5;

/**
 * Trim timeline: a strip of frames with the kept part highlighted and the playhead,
 * which also works as a scrubber (click, drag or arrow keys), and a two-thumb slider
 * for the start and the end.
 */
export function Timeline({
  duration,
  start,
  end,
  current,
  thumbnails,
  onRangeChange,
  onSeek,
}: {
  duration: number;
  start: number;
  end: number;
  current: number;
  thumbnails: (string | undefined)[];
  onRangeChange: (start: number, end: number, moved: "start" | "end") => void;
  onSeek: (time: number) => void;
}) {
  const t = useTranslations("media.trim");
  const strip = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const pct = (time: number) => `${(Math.min(duration, Math.max(0, time)) / duration) * 100}%`;
  const step = 0.1;
  const minSteps = Math.min(Math.round(MIN_LENGTH / step), Math.max(1, Math.floor(duration / step) - 1));

  function timeAt(event: PointerEvent) {
    const box = strip.current?.getBoundingClientRect();
    if (!box || box.width === 0) return current;
    return Math.min(duration, Math.max(0, ((event.clientX - box.left) / box.width) * duration));
  }

  function onKeyDown(event: KeyboardEvent) {
    const big = event.shiftKey ? 5 : 1;
    const next =
      event.key === "ArrowLeft" || event.key === "ArrowDown"
        ? current - big
        : event.key === "ArrowRight" || event.key === "ArrowUp"
          ? current + big
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? duration
              : null;
    if (next === null) return;
    event.preventDefault();
    onSeek(Math.min(duration, Math.max(0, next)));
  }

  return (
    <div className="space-y-1">
      <div
        ref={strip}
        role="slider"
        tabIndex={0}
        aria-label={t("position")}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration * 10) / 10}
        aria-valuenow={Math.round(current * 10) / 10}
        aria-valuetext={formatClock(current)}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          dragging.current = true;
          onSeek(timeAt(event));
        }}
        onPointerMove={(event) => dragging.current && onSeek(timeAt(event))}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
        className="relative flex h-14 cursor-pointer touch-none overflow-hidden rounded-lg border bg-muted select-none focus-visible:ring-4 focus-visible:ring-ring/30 focus-visible:outline-none"
      >
        {thumbnails.map((src, index) => (
          <div key={index} className="h-full min-w-0 flex-1 border-r border-black/20 last:border-r-0">
            {src && <img src={src} alt="" draggable={false} className="size-full object-cover" />}
          </div>
        ))}
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 bg-black/60" style={{ width: pct(start) }} />
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 bg-black/60" style={{ left: pct(end) }} />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 rounded-md border-2 border-primary"
          style={{ left: pct(start), width: `calc(${pct(end)} - ${pct(start)})` }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.5)]"
          style={{ left: pct(current) }}
        />
      </div>
      <Slider
        min={0}
        max={duration}
        step={step}
        minStepsBetweenThumbs={minSteps}
        value={[start, end]}
        thumbLabels={[t("startThumb"), t("endThumb")]}
        onValueChange={([nextStart, nextEnd]) => {
          if (nextStart === undefined || nextEnd === undefined) return;
          onRangeChange(nextStart, nextEnd, Math.abs(nextStart - start) > Math.abs(nextEnd - end) ? "start" : "end");
        }}
      />
      <div className="flex items-baseline justify-between gap-2 font-mono text-xs text-muted-foreground">
        <span>{formatClock(start)}</span>
        <span className="font-sans font-medium text-foreground">{t("selection", { length: formatClock(end - start) })}</span>
        <span>{formatClock(end)}</span>
      </div>
    </div>
  );
}

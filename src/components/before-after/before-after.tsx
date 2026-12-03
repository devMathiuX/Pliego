"use client";

/* eslint-disable @next/next/no-img-element -- previews are local blob: URLs, next/image can't optimize them */

import { useRef, useState, type PointerEvent } from "react";
import { cn } from "@/lib/cn";

interface BeforeAfterProps {
  beforeSrc: string;
  afterSrc: string;
  beforeLabel: string;
  afterLabel: string;
  /** Accessible name of the slider, e.g. "Compare original and compressed". */
  sliderLabel: string;
  className?: string;
}

/**
 * Before/after comparator. Drag anywhere on the image (mouse, pen or finger),
 * or focus it and use the arrow keys. Vertical swipes still scroll the page on phones.
 */
export function BeforeAfter({
  beforeSrc,
  afterSrc,
  beforeLabel,
  afterLabel,
  sliderLabel,
  className,
}: BeforeAfterProps) {
  const [position, setPosition] = useState(50);
  const [ratio, setRatio] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  function moveTo(clientX: number) {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const percent = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.min(100, Math.max(0, percent)));
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    dragging.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    moveTo(event.clientX);
  }

  return (
    <div
      ref={containerRef}
      className={cn(
        "group relative w-full cursor-ew-resize touch-pan-y overflow-hidden rounded-xl border select-none",
        // Checkerboard so transparent areas are visible.
        "bg-[conic-gradient(var(--muted)_25%,transparent_0_50%,var(--muted)_0_75%,transparent_0)] bg-[length:20px_20px]",
        className,
      )}
      style={{ aspectRatio: ratio ?? 4 / 3, maxHeight: "70vh" }}
      onPointerDown={onPointerDown}
      onPointerMove={(event) => dragging.current && moveTo(event.clientX)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      <img
        src={afterSrc}
        alt={afterLabel}
        draggable={false}
        className="absolute inset-0 size-full object-contain"
      />
      <img
        src={beforeSrc}
        alt={beforeLabel}
        draggable={false}
        onLoad={(event) => {
          const { naturalWidth, naturalHeight } = event.currentTarget;
          if (naturalWidth && naturalHeight) setRatio(naturalWidth / naturalHeight);
        }}
        className="absolute inset-0 size-full object-contain"
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      />

      {/* Divider and handle */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.2)]"
        style={{ left: `${position}%` }}
      >
        <div className="absolute top-1/2 left-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border bg-surface text-foreground shadow-sm group-has-[input:focus-visible]:ring-4 group-has-[input:focus-visible]:ring-ring/40">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 6l-6 6 6 6M15 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>

      <span className="pointer-events-none absolute top-2 left-2 rounded-md bg-black/60 px-2 py-1 font-mono text-xs text-white">
        {beforeLabel}
      </span>
      <span className="pointer-events-none absolute top-2 right-2 rounded-md bg-black/60 px-2 py-1 font-mono text-xs text-white">
        {afterLabel}
      </span>

      {/* Keyboard and screen-reader control. */}
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={Math.round(position)}
        onChange={(event) => setPosition(Number(event.target.value))}
        aria-label={sliderLabel}
        aria-valuetext={`${Math.round(position)}%`}
        className="sr-only"
      />
    </div>
  );
}

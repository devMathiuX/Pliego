"use client";

/* eslint-disable @next/next/no-img-element -- local blob: preview */

import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { RelativeRect } from "@/lib/image/geometry";

type Handle = "move" | "nw" | "ne" | "sw" | "se";

interface CropOverlayProps {
  /** Pixel aspect ratio (width / height) to keep, or null for a free crop. */
  ratio: number | null;
  value: RelativeRect;
  onChange: (rect: RelativeRect) => void;
  /** Natural size of the preview image, needed to keep pixel ratios. */
  naturalSize: { width: number; height: number };
  label: string;
}

interface CropperProps extends CropOverlayProps {
  src: string;
}

const MIN = 0.05;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Crop box over an image. */
export function Cropper({ src, ...overlay }: CropperProps) {
  return (
    <CropFrame>
      <img src={src} alt="" draggable={false} className="block max-h-[60vh] w-auto max-w-full" />
      <CropOverlay {...overlay} />
    </CropFrame>
  );
}

/** Box that sizes itself to the media inside it (an image or a video) and holds a CropOverlay. */
export function CropFrame({ children }: { children: ReactNode }) {
  return <div className="relative mx-auto w-fit touch-none overflow-hidden rounded-xl border select-none">{children}</div>;
}

/**
 * Crop box laid over the media of a CropFrame. Drag the box to move it and the corners to
 * resize it, with a mouse, pen or finger. With the box focused, arrow keys move it
 * (Shift + arrows resize). Coordinates are relative (0–1), so they apply to any size.
 */
export function CropOverlay({ ratio, value, onChange, naturalSize, label }: CropOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ handle: Handle; startX: number; startY: number; start: RelativeRect } | null>(null);
  const [active, setActive] = useState(false);

  // A pixel ratio expressed in relative units: relW / relH = ratio * H / W.
  const relativeRatio = ratio ? (ratio * naturalSize.height) / naturalSize.width : null;

  function point(event: PointerEvent) {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
  }

  function resizeFrom(start: RelativeRect, handle: Exclude<Handle, "move">, x: number, y: number): RelativeRect {
    // The corner opposite to the dragged one stays put.
    const anchorX = handle.includes("w") ? start.x + start.width : start.x;
    const anchorY = handle.includes("n") ? start.y + start.height : start.y;
    let width = Math.abs(clamp(x, 0, 1) - anchorX);
    let height = Math.abs(clamp(y, 0, 1) - anchorY);
    if (relativeRatio) {
      // Follow the larger movement, then fit inside the image.
      if (width / height > relativeRatio) height = width / relativeRatio;
      else width = height * relativeRatio;
      const maxWidth = handle.includes("w") ? anchorX : 1 - anchorX;
      const maxHeight = handle.includes("n") ? anchorY : 1 - anchorY;
      const fit = Math.min(1, maxWidth / width, maxHeight / height);
      width *= fit;
      height *= fit;
    }
    width = Math.max(MIN, width);
    height = Math.max(MIN, height);
    return {
      x: handle.includes("w") ? anchorX - width : anchorX,
      y: handle.includes("n") ? anchorY - height : anchorY,
      width,
      height,
    };
  }

  function onPointerDown(event: PointerEvent<HTMLElement>, handle: Handle) {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const { x, y } = point(event);
    drag.current = { handle, startX: x, startY: y, start: value };
    setActive(true);
  }

  function onPointerMove(event: PointerEvent) {
    const current = drag.current;
    if (!current) return;
    const { x, y } = point(event);
    if (current.handle === "move") {
      const { start } = current;
      onChange({
        ...start,
        x: clamp(start.x + x - current.startX, 0, 1 - start.width),
        y: clamp(start.y + y - current.startY, 0, 1 - start.height),
      });
    } else {
      onChange(resizeFrom(current.start, current.handle, x, y));
    }
  }

  function endDrag() {
    drag.current = null;
    setActive(false);
  }

  function onKeyDown(event: KeyboardEvent) {
    const step = 0.01;
    const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
    const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
    if (!dx && !dy) return;
    event.preventDefault();
    if (event.shiftKey) {
      onChange(resizeFrom(value, "se", value.x + value.width + dx, value.y + value.height + (relativeRatio ? dx / relativeRatio : dy)));
    } else {
      onChange({
        ...value,
        x: clamp(value.x + dx, 0, 1 - value.width),
        y: clamp(value.y + dy, 0, 1 - value.height),
      });
    }
  }

  const pct = (n: number) => `${n * 100}%`;
  const handles: Exclude<Handle, "move">[] = ["nw", "ne", "sw", "se"];

  return (
    <div ref={containerRef} className="absolute inset-0" onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}>
      {/* Dimmed area outside the crop, drawn with a huge box-shadow around the box. */}
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuetext={`${Math.round(value.width * naturalSize.width)}×${Math.round(value.height * naturalSize.height)} px`}
        aria-valuenow={Math.round(value.x * 100)}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => onPointerDown(event, "move")}
        className="absolute cursor-move border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.5)] outline-offset-2"
        style={{ left: pct(value.x), top: pct(value.y), width: pct(value.width), height: pct(value.height) }}
      >
        {/* Rule-of-thirds guides while dragging */}
        {active && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
            {Array.from({ length: 9 }, (_, i) => (
              <div key={i} className="border border-white/30" />
            ))}
          </div>
        )}
        {handles.map((handle) => (
          <span
            key={handle}
            aria-hidden="true"
            onPointerDown={(event) => onPointerDown(event, handle)}
            className="absolute flex size-11 items-center justify-center"
            style={{
              left: handle.includes("w") ? -22 : undefined,
              right: handle.includes("e") ? -22 : undefined,
              top: handle.includes("n") ? -22 : undefined,
              bottom: handle.includes("s") ? -22 : undefined,
              cursor: handle === "nw" || handle === "se" ? "nwse-resize" : "nesw-resize",
            }}
          >
            <span className="size-4 rounded-full border-2 border-white bg-primary" />
          </span>
        ))}
      </div>
    </div>
  );
}

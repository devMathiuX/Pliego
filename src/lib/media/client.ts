"use client";

import { useEffect, useState } from "react";
import { MediaEngine } from "./engine";

export { AUDIO_ACCEPT, VIDEO_ACCEPT } from "./accept";

export function useMediaEngine(): MediaEngine {
  const [engine] = useState(() => new MediaEngine());
  useEffect(() => () => engine.terminate(), [engine]);
  return engine;
}

export function toBlob(bytes: Uint8Array, type: string): Blob {
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type });
}

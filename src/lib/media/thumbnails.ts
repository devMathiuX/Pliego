"use client";

function once(target: HTMLVideoElement, event: string, signal: AbortSignal, timeout = 8000): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (error?: Error) => {
      clearTimeout(timer);
      target.removeEventListener(event, ok);
      target.removeEventListener("error", fail);
      signal.removeEventListener("abort", stop);
      if (error) reject(error);
      else resolve();
    };
    const ok = () => done();
    const fail = () => done(new Error("video error"));
    const stop = () => done(new Error("aborted"));
    const timer = setTimeout(() => done(new Error("timeout")), timeout);
    target.addEventListener(event, ok, { once: true });
    target.addEventListener("error", fail, { once: true });
    signal.addEventListener("abort", stop, { once: true });
  });
}

/**
 * Small frames along a video, for the trim timeline. Uses a hidden <video> and a canvas,
 * so it only works for formats the browser can play. Frames arrive one by one through
 * `onFrame`; a failure just leaves the rest empty.
 */
export async function videoThumbnails(
  url: string,
  count: number,
  height: number,
  signal: AbortSignal,
  onFrame: (index: number, dataUrl: string) => void,
): Promise<void> {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;
  try {
    await once(video, "loadeddata", signal);
    const { duration, videoWidth, videoHeight } = video;
    if (!Number.isFinite(duration) || !videoWidth || !videoHeight) return;
    const canvas = document.createElement("canvas");
    // Twice the shown size, for sharp frames on high-density screens.
    canvas.height = height * 2;
    canvas.width = Math.round((canvas.height * videoWidth) / videoHeight);
    const context = canvas.getContext("2d");
    if (!context) return;
    for (let index = 0; index < count; index++) {
      if (signal.aborted) return;
      video.currentTime = (duration * (index + 0.5)) / count;
      await once(video, "seeked", signal);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      onFrame(index, canvas.toDataURL("image/jpeg", 0.6));
    }
  } catch {
    // No thumbnails: the timeline still works without them.
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}

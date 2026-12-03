import { toPixelRect, type RelativeRect, type Size } from "@/lib/image/geometry";

/**
 * ffmpeg command lines for each tool. Pure functions, unit-tested.
 * Every encode uses `-preset veryfast` where it applies: WebAssembly is several times
 * slower than native ffmpeg, so speed matters more than the last few percent of size.
 */

export const VIDEO_FORMATS = ["mp4", "webm", "mov", "mkv"] as const;
export type VideoFormat = (typeof VIDEO_FORMATS)[number];

export const AUDIO_FORMATS = ["mp3", "m4a", "ogg", "wav", "flac"] as const;
export type AudioFormat = (typeof AUDIO_FORMATS)[number];

export const MEDIA_MIME: Record<VideoFormat | AudioFormat | "gif", string> = {
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  wav: "audio/wav",
  flac: "audio/flac",
  gif: "image/gif",
};

const H264 = ["-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p"];
// Even dimensions are required by yuv420p.
const evenSize = "scale=trunc(iw/2)*2:trunc(ih/2)*2";

function scaleFilter(maxHeight: number | null): string {
  // Never upscale; keep the aspect ratio and even dimensions.
  return maxHeight ? `scale=-2:'min(${maxHeight},ih)'` : evenSize;
}

export function audioCodecArgs(format: AudioFormat, bitrate = 192): string[] {
  switch (format) {
    case "mp3":
      return ["-c:a", "libmp3lame", "-b:a", `${bitrate}k`];
    case "m4a":
      return ["-c:a", "aac", "-b:a", `${bitrate}k`];
    case "ogg":
      return ["-c:a", "libvorbis", "-q:a", "5"];
    case "wav":
      return ["-c:a", "pcm_s16le"];
    case "flac":
      return ["-c:a", "flac"];
  }
}

export function convertVideoArgs(input: string, output: string, format: VideoFormat): string[] {
  const video =
    format === "webm"
      ? ["-c:v", "libvpx", "-deadline", "realtime", "-cpu-used", "8", "-crf", "10", "-b:v", "2M"]
      : [...H264, "-crf", "23"];
  const audio = format === "webm" ? ["-c:a", "libopus", "-b:a", "128k"] : ["-c:a", "aac", "-b:a", "160k"];
  const container = format === "mp4" || format === "mov" ? ["-movflags", "+faststart"] : [];
  return ["-i", input, "-vf", evenSize, ...video, ...audio, ...container, output];
}

export function convertAudioArgs(input: string, output: string, format: AudioFormat): string[] {
  return ["-i", input, "-vn", "-map", "0:a:0", ...audioCodecArgs(format), output];
}

export const COMPRESS_PRESETS = ["whatsapp", "balanced", "small"] as const;
export type CompressPreset = (typeof COMPRESS_PRESETS)[number] | "custom";

export interface CompressSettings {
  preset: CompressPreset;
  /** Only for "custom": 18 (best) to 36 (smallest). */
  crf: number;
  /** Only for "custom": maximum height in pixels, or null to keep it. */
  maxHeight: number | null;
}

export const PRESET_SETTINGS: Record<(typeof COMPRESS_PRESETS)[number], { crf: number; maxHeight: number | null; audio: number }> = {
  // 720p is what WhatsApp sends anyway; it keeps most clips small enough to share.
  whatsapp: { crf: 28, maxHeight: 720, audio: 96 },
  balanced: { crf: 26, maxHeight: 1080, audio: 128 },
  small: { crf: 32, maxHeight: 480, audio: 64 },
};

export function compressVideoArgs(input: string, output: string, settings: CompressSettings): string[] {
  const { crf, maxHeight, audio } =
    settings.preset === "custom" ? { crf: settings.crf, maxHeight: settings.maxHeight, audio: 128 } : PRESET_SETTINGS[settings.preset];
  return [
    "-i",
    input,
    "-vf",
    scaleFilter(maxHeight),
    ...H264,
    "-crf",
    String(crf),
    "-c:a",
    "aac",
    "-b:a",
    `${audio}k`,
    "-movflags",
    "+faststart",
    output,
  ];
}

export interface GifSettings {
  /** Seconds. */
  start: number;
  duration: number;
  fps: number;
  width: number;
}

/** Two-pass palette (palettegen + paletteuse) in one filter graph: much better colors than the default. */
export function gifArgs(input: string, output: string, gif: GifSettings): string[] {
  const filters = `fps=${gif.fps},scale=${gif.width}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`;
  return ["-ss", String(gif.start), "-t", String(gif.duration), "-i", input, "-filter_complex", filters, "-loop", "0", output];
}

export const VIDEO_ROTATIONS = [0, 90, 180, 270] as const;
export type VideoRotation = (typeof VIDEO_ROTATIONS)[number];

export interface VideoEditSettings {
  /** Seconds. */
  start: number;
  end: number;
  /** Length of the whole video, in seconds. */
  duration: number;
  /** Frame size as shown (after the rotation stored in the file, which ffmpeg also applies). */
  source: Size;
  /** Part of the frame to keep, or null for all of it. */
  crop: RelativeRect | null;
  /** Shorter side of the result in pixels (1080, 720…), or null to keep it. Never upscales. */
  maxShortSide: number | null;
  /** Clockwise. */
  rotate: VideoRotation;
  /** Mirror left to right. */
  flip: boolean;
  mute: boolean;
  /** "fast" copies the streams without re-encoding: instant, but cuts at the nearest keyframe. */
  mode: "exact" | "fast";
}

export interface VideoEditPlan {
  /** Crop in pixels (even sizes), or null when the whole frame is kept. */
  crop: { x: number; y: number; width: number; height: number } | null;
  /** Size after the crop and the scale, before rotating. */
  scaled: Size | null;
  /** Final frame size. */
  output: Size;
}

const even = (value: number) => Math.max(2, Math.floor(value / 2) * 2);

/** Works out the crop, scale and final size. Every size is even, as yuv420p requires. */
export function planVideoEdit(settings: Pick<VideoEditSettings, "source" | "crop" | "maxShortSide" | "rotate">): VideoEditPlan {
  const { source } = settings;
  const pixels = toPixelRect(source, settings.crop ?? { x: 0, y: 0, width: 1, height: 1 });
  const cropped = { ...pixels, width: even(pixels.width), height: even(pixels.height) };
  const crop = cropped.width === source.width && cropped.height === source.height ? null : cropped;
  let size: Size = { width: cropped.width, height: cropped.height };
  let scaled: Size | null = null;
  const short = Math.min(size.width, size.height);
  if (settings.maxShortSide && short > settings.maxShortSide) {
    const factor = settings.maxShortSide / short;
    size = { width: even(Math.round(size.width * factor)), height: even(Math.round(size.height * factor)) };
    scaled = size;
  }
  const sideways = settings.rotate === 90 || settings.rotate === 270;
  return { crop, scaled, output: sideways ? { width: size.height, height: size.width } : size };
}

/** True when the settings change the picture, so the video has to be re-encoded. */
export function changesFrame(settings: Pick<VideoEditSettings, "crop" | "maxShortSide" | "rotate" | "flip">): boolean {
  return settings.crop !== null || settings.maxShortSide !== null || settings.rotate !== 0 || settings.flip;
}

const seconds = (value: number) => String(Math.round(value * 1000) / 1000);

/**
 * Trim, crop, resize, rotate and mirror in one pass. `-ss` before `-i` seeks fast, and is
 * still frame-accurate when re-encoding. Filters run in that order: crop, scale, rotate, mirror.
 */
export function editVideoArgs(input: string, output: string, settings: VideoEditSettings): string[] {
  const { start, end, duration } = settings;
  const trim = [
    ...(start > 0.01 ? ["-ss", seconds(start)] : []),
    "-i",
    input,
    ...(end < duration - 0.01 || start > 0.01 ? ["-t", seconds(end - start)] : []),
  ];
  const audio = settings.mute ? ["-an"] : null;

  if (settings.mode === "fast" && !changesFrame(settings)) {
    return [...trim, "-map", "0:v:0?", "-map", "0:a:0?", "-c", "copy", ...(audio ?? []), "-avoid_negative_ts", "make_zero", output];
  }

  const plan = planVideoEdit(settings);
  const filters: string[] = [];
  if (plan.crop) filters.push(`crop=${plan.crop.width}:${plan.crop.height}:${plan.crop.x}:${plan.crop.y}`);
  if (plan.scaled) filters.push(`scale=${plan.scaled.width}:${plan.scaled.height}:flags=lanczos`);
  if (settings.rotate === 90) filters.push("transpose=1");
  if (settings.rotate === 180) filters.push("hflip", "vflip");
  if (settings.rotate === 270) filters.push("transpose=2");
  if (settings.flip) filters.push("hflip");
  // setsar=1 keeps players from stretching the cropped frame.
  if (filters.length) filters.push("setsar=1");
  return [
    ...trim,
    ...(filters.length ? ["-vf", filters.join(",")] : []),
    ...H264,
    "-crf",
    "23",
    ...(audio ?? ["-c:a", "aac", "-b:a", "160k"]),
    "-movflags",
    "+faststart",
    output,
  ];
}

/** Container for a fast (stream copy) cut: the same as the input when ffmpeg can write it. */
export function copyExtension(name: string): VideoFormat {
  const extension = /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase();
  if (extension === "m4v") return "mp4";
  return (VIDEO_FORMATS as readonly string[]).includes(extension ?? "") ? (extension as VideoFormat) : "mkv";
}

/** 63.25 → "1:03.2"; 3725 → "1:02:05.0" */
export function formatClock(value: number): string {
  const tenths = Math.max(0, Math.round(value * 10));
  const hours = Math.floor(tenths / 36000);
  const minutes = Math.floor((tenths % 36000) / 600);
  const secs = ((tenths % 600) / 10).toFixed(1).padStart(4, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${secs}` : `${minutes}:${secs}`;
}

/** Audio track out of a video. AAC is copied as is into .m4a (no quality loss, instant). */
export function extractAudioArgs(input: string, output: string, format: AudioFormat, copy: boolean): string[] {
  if (copy) return ["-i", input, "-vn", "-map", "0:a:0", "-c:a", "copy", output];
  return convertAudioArgs(input, output, format);
}

/** Removes container and stream metadata without re-encoding. */
export function stripMetadataArgs(input: string, output: string): string[] {
  return [
    "-i",
    input,
    "-map",
    "0",
    "-map_metadata",
    "-1",
    "-map_chapters",
    "-1",
    "-c",
    "copy",
    "-fflags",
    "+bitexact",
    "-flags:v",
    "+bitexact",
    "-flags:a",
    "+bitexact",
    output,
  ];
}

export const PROBE_ARGS = (input: string, output: string) => [
  "-v",
  "error",
  "-print_format",
  "json",
  "-show_format",
  "-show_streams",
  input,
  "-o",
  output,
];

/** "Duration: 00:01:02.50" → 62.5 */
export function parseDuration(line: string): number | null {
  const match = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(line);
  return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : null;
}

/** "time=00:00:01.20" in ffmpeg's progress lines → 1.2 */
export function parseTime(line: string): number | null {
  const match = /time=\s*(-?)(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(line);
  if (!match || match[1] === "-") return null;
  return Number(match[2]) * 3600 + Number(match[3]) * 60 + Number(match[4]);
}

export interface MediaInfo {
  format: string | null;
  duration: number | null;
  bitRate: number | null;
  size: number | null;
  tags: Record<string, string>;
  streams: {
    type: "video" | "audio" | "subtitle" | "other";
    codec: string | null;
    width?: number;
    height?: number;
    fps?: number;
    sampleRate?: number;
    channels?: number;
    bitRate?: number | null;
    language?: string;
  }[];
}

const num = (value: unknown): number | null => {
  const parsed = typeof value === "string" ? Number(value) : typeof value === "number" ? value : NaN;
  return Number.isFinite(parsed) ? parsed : null;
};

function fraction(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const [a, b] = value.split("/").map(Number);
  if (!a || !b) return undefined;
  return Math.round((a / b) * 100) / 100;
}

/** Tags that ffmpeg adds by itself and say nothing about the person or the device. */
const TECHNICAL_TAGS = new Set(["major_brand", "minor_version", "compatible_brands", "encoder", "handler_name", "vendor_id"]);

export function parseProbe(json: string): MediaInfo {
  const data = JSON.parse(json) as {
    format?: { format_long_name?: string; format_name?: string; duration?: string; bit_rate?: string; size?: string; tags?: Record<string, string> };
    streams?: Record<string, unknown>[];
  };
  const tags: Record<string, string> = {};
  for (const [key, value] of Object.entries(data.format?.tags ?? {})) {
    if (!TECHNICAL_TAGS.has(key.toLowerCase())) tags[key.toLowerCase()] = value;
  }
  return {
    format: data.format?.format_long_name ?? data.format?.format_name ?? null,
    duration: num(data.format?.duration),
    bitRate: num(data.format?.bit_rate),
    size: num(data.format?.size),
    tags,
    streams: (data.streams ?? []).map((stream) => {
      const kind = stream.codec_type;
      const type = kind === "video" || kind === "audio" || kind === "subtitle" ? kind : "other";
      const streamTags = (stream.tags ?? {}) as Record<string, string>;
      return {
        type,
        codec: typeof stream.codec_name === "string" ? stream.codec_name : null,
        ...(type === "video" ? { width: num(stream.width) ?? undefined, height: num(stream.height) ?? undefined, fps: fraction(stream.avg_frame_rate) } : {}),
        ...(type === "audio" ? { sampleRate: num(stream.sample_rate) ?? undefined, channels: num(stream.channels) ?? undefined } : {}),
        bitRate: num(stream.bit_rate),
        language: streamTags.language && streamTags.language !== "und" ? streamTags.language : undefined,
      };
    }),
  };
}

/** "clip.mov" → "clip-suffix.mp4" */
export function mediaName(name: string, extension: string, suffix = ""): string {
  return `${name.replace(/\.[^.]+$/, "") || "pliego"}${suffix}.${extension}`;
}

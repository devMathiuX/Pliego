import { describe, expect, it } from "vitest";
import {
  compressVideoArgs,
  convertVideoArgs,
  extractAudioArgs,
  gifArgs,
  mediaName,
  parseDuration,
  parseProbe,
  parseTime,
  stripMetadataArgs,
} from "./commands";

describe("ffmpeg commands", () => {
  it("uses a fast H.264 preset for MP4", () => {
    const args = convertVideoArgs("in.mov", "out.mp4", "mp4");
    expect(args).toContain("libx264");
    expect(args.join(" ")).toContain("-preset veryfast");
    expect(args.at(-1)).toBe("out.mp4");
  });

  it("applies the preset or the custom quality when compressing", () => {
    const whatsapp = compressVideoArgs("in.mp4", "out.mp4", { preset: "whatsapp", crf: 20, maxHeight: null }).join(" ");
    expect(whatsapp).toContain("-crf 28");
    expect(whatsapp).toContain("720");
    const custom = compressVideoArgs("in.mp4", "out.mp4", { preset: "custom", crf: 20, maxHeight: null }).join(" ");
    expect(custom).toContain("-crf 20");
    expect(custom).toContain("-preset veryfast");
  });

  it("builds a palette for GIFs", () => {
    const args = gifArgs("in.mp4", "out.gif", { start: 1.5, duration: 3, fps: 12, width: 480 });
    expect(args.slice(0, 4)).toEqual(["-ss", "1.5", "-t", "3"]);
    const graph = args[args.indexOf("-filter_complex") + 1];
    expect(graph).toContain("palettegen");
    expect(graph).toContain("paletteuse");
    expect(graph).toContain("fps=12,scale=480:-1");
  });

  it("copies the audio track when asked", () => {
    expect(extractAudioArgs("in.mp4", "out.m4a", "m4a", true)).toEqual(["-i", "in.mp4", "-vn", "-map", "0:a:0", "-c:a", "copy", "out.m4a"]);
    expect(extractAudioArgs("in.mp4", "out.mp3", "mp3", false)).toContain("libmp3lame");
  });

  it("strips metadata without re-encoding", () => {
    const args = stripMetadataArgs("in.mp4", "out.mp4").join(" ");
    expect(args).toContain("-map_metadata -1");
    expect(args).toContain("-c copy");
  });
});

describe("ffmpeg output parsing", () => {
  it("reads duration and progress lines", () => {
    expect(parseDuration("  Duration: 00:01:02.50, start: 0.000000, bitrate: 1205 kb/s")).toBe(62.5);
    expect(parseTime("frame=   48 fps=0.0 q=28.0 size=       0kB time=00:00:01.20 bitrate=   0.3kbits/s")).toBeCloseTo(1.2);
    expect(parseTime("time=-00:00:00.04")).toBeNull();
    expect(parseDuration("Stream #0:0")).toBeNull();
  });

  it("parses ffprobe JSON", () => {
    const info = parseProbe(
      JSON.stringify({
        format: { format_name: "mov,mp4,m4a,3gp,3g2,mj2", duration: "2.000000", bit_rate: "512000", size: "128000", tags: { title: "Prueba", major_brand: "isom", encoder: "Lavf" } },
        streams: [
          { codec_type: "video", codec_name: "h264", width: 320, height: 240, avg_frame_rate: "25/1" },
          { codec_type: "audio", codec_name: "aac", sample_rate: "44100", channels: 2 },
        ],
      }),
    );
    expect(info.duration).toBe(2);
    expect(info.size).toBe(128000);
    expect(info.tags.title).toBe("Prueba");
    expect(info.tags.major_brand).toBeUndefined();
    expect(info.streams.map((stream) => stream.type)).toEqual(["video", "audio"]);
    expect(info.streams[0]).toMatchObject({ codec: "h264", width: 320, height: 240, fps: 25 });
    expect(info.streams[1]).toMatchObject({ codec: "aac", channels: 2, sampleRate: 44100 });
  });

  it("names outputs", () => {
    expect(mediaName("clip.final.mov", "mp4")).toBe("clip.final.mp4");
    expect(mediaName("clip.mp4", "mp4", "-comprimido")).toBe("clip-comprimido.mp4");
  });
});

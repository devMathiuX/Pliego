import { describe, expect, it } from "vitest";
import { getSizeLimit } from "./limits";

const MB = 1_000_000;

describe("getSizeLimit", () => {
  it("uses the documented limits on desktop", () => {
    const desktop = { isMobile: false, deviceMemory: 16 };
    expect(getSizeLimit("image", desktop)).toBe(50 * MB);
    expect(getSizeLimit("pdf", desktop)).toBe(100 * MB);
    expect(getSizeLimit("video", desktop)).toBe(500 * MB);
  });

  it("lowers the video limit on phones and low-memory devices", () => {
    expect(getSizeLimit("video", { isMobile: true })).toBe(150 * MB);
    expect(getSizeLimit("video", { isMobile: false, deviceMemory: 4 })).toBe(150 * MB);
  });

  it("keeps the desktop limit when device memory is unknown", () => {
    expect(getSizeLimit("video", { isMobile: false })).toBe(500 * MB);
  });
});

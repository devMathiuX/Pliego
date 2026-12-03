import { describe, expect, it } from "vitest";
import { formatBytes, percentSaved } from "./format-bytes";

describe("formatBytes", () => {
  it("formats bytes with decimal units", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(999)).toBe("999 B");
    expect(formatBytes(1_500)).toBe("1.5 KB");
    expect(formatBytes(1_534_000)).toBe("1.5 MB");
    expect(formatBytes(250_000_000)).toBe("250 MB");
    expect(formatBytes(2_000_000_000)).toBe("2 GB");
  });

  it("uses the locale's decimal separator", () => {
    expect(formatBytes(1_534_000, "es")).toBe("1,5 MB");
  });

  it("handles invalid input", () => {
    expect(formatBytes(-1)).toBe("—");
    expect(formatBytes(Number.NaN)).toBe("—");
  });
});

describe("percentSaved", () => {
  it("is positive when the file got smaller", () => {
    expect(percentSaved(1000, 250)).toBe(75);
  });
  it("is negative when the file grew", () => {
    expect(percentSaved(1000, 1100)).toBe(-10);
  });
  it("is 0 for empty originals", () => {
    expect(percentSaved(0, 10)).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import { matchesAccept } from "./accept";

describe("matchesAccept", () => {
  const accept = "image/png,.jpg,video/*";

  it("matches exact MIME types", () => {
    expect(matchesAccept({ name: "a.png", type: "image/png" }, accept)).toBe(true);
  });
  it("matches extensions even without a MIME type", () => {
    expect(matchesAccept({ name: "photo.JPG", type: "" }, accept)).toBe(true);
  });
  it("matches wildcard MIME types", () => {
    expect(matchesAccept({ name: "clip.mov", type: "video/quicktime" }, accept)).toBe(true);
  });
  it("rejects everything else", () => {
    expect(matchesAccept({ name: "doc.pdf", type: "application/pdf" }, accept)).toBe(false);
  });
  it("accepts anything when the list is empty", () => {
    expect(matchesAccept({ name: "x", type: "" }, "")).toBe(true);
  });
});

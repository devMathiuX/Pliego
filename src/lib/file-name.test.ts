import { describe, expect, it } from "vitest";
import { dedupeFileNames, getExtension, replaceExtension } from "./file-name";

describe("getExtension", () => {
  it("returns the lower-case extension", () => {
    expect(getExtension("Photo.JPG")).toBe("jpg");
    expect(getExtension("archive.tar.gz")).toBe("gz");
  });
  it("returns an empty string when there is none", () => {
    expect(getExtension("README")).toBe("");
    expect(getExtension(".gitignore")).toBe("");
    expect(getExtension("file.")).toBe("");
  });
});

describe("replaceExtension", () => {
  it("replaces or adds the extension", () => {
    expect(replaceExtension("photo.jpeg", "webp")).toBe("photo.webp");
    expect(replaceExtension("photo", "png")).toBe("photo.png");
    expect(replaceExtension("my.holiday.png", "avif")).toBe("my.holiday.avif");
  });
});

describe("dedupeFileNames", () => {
  it("adds a counter to repeated names, case-insensitively", () => {
    expect(dedupeFileNames(["a.jpg", "b.jpg", "A.jpg", "a.jpg"])).toEqual([
      "a.jpg",
      "b.jpg",
      "A (1).jpg",
      "a (2).jpg",
    ]);
  });
  it("handles names without extension", () => {
    expect(dedupeFileNames(["notes", "notes"])).toEqual(["notes", "notes (1)"]);
  });
});

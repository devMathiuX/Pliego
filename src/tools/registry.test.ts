import { describe, expect, it } from "vitest";
import { routing } from "@/i18n/routing";
import { PAGES } from "@/lib/pages";
import { ISOLATED_SLUGS, isIsolatedPath } from "./isolation";
import { TOOLS, getToolBySlug, localizePath } from "./registry";
import type { ToolDefinition } from "./types";

describe("tool registry", () => {
  it("has unique ids and unique slugs per locale", () => {
    const ids = TOOLS.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const locale of routing.locales) {
      const slugs = [...TOOLS, ...PAGES].map((tool) => tool.slug[locale]);
      expect(new Set(slugs).size).toBe(slugs.length);
    }
  });

  it("uses URL-safe slugs", () => {
    for (const tool of TOOLS) {
      for (const slug of Object.values(tool.slug)) expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it("finds available tools by their localized slug", () => {
    expect(getToolBySlug("es", "comprimir-imagen")?.id).toBe("image-compress");
    expect(getToolBySlug("en", "compress-image")?.id).toBe("image-compress");
    expect(getToolBySlug("en", "comprimir-imagen")).toBeUndefined();
  });

  it("translates tool paths between locales", () => {
    expect(localizePath("/es/comprimir-imagen", "en")).toBe("/en/compress-image");
    expect(localizePath("/en/compress-image", "es")).toBe("/es/comprimir-imagen");
    expect(localizePath("/es", "en")).toBe("/en");
    expect(localizePath("/es/privacidad", "en")).toBe("/en/privacy");
    expect(localizePath("/en/about", "es")).toBe("/es/acerca-de");
    expect(localizePath("/es/otra-cosa", "en")).toBe("/en/otra-cosa");
  });

  it("isolates exactly the ffmpeg tools", () => {
    for (const locale of routing.locales) {
      const isolated = (TOOLS as readonly ToolDefinition[]).filter((tool) => tool.status === "available" && tool.isolated)
        .map((tool) => tool.slug[locale])
        .sort();
      expect(isolated).toEqual([...ISOLATED_SLUGS[locale]].sort());
    }
    expect(isIsolatedPath("/es/video-a-gif")).toBe(true);
    expect(isIsolatedPath("/en/video-to-gif/")).toBe(true);
    expect(isIsolatedPath("/es/comprimir-imagen")).toBe(false);
  });
});

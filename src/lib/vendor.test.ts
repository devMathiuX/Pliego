import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { VENDOR_VERSIONS } from "./vendor";

describe("vendor paths", () => {
  it.each(Object.entries(VENDOR_VERSIONS))("%s matches the installed version", (name, version) => {
    const pkg = JSON.parse(readFileSync(join(process.cwd(), "node_modules", name, "package.json"), "utf8"));
    expect(pkg.version).toBe(version);
  });

  it("Spanish and English models share a version", () => {
    const read = (lang: string) =>
      JSON.parse(readFileSync(join(process.cwd(), "node_modules", "@tesseract.js-data", lang, "package.json"), "utf8")).version;
    expect(read("spa")).toBe(read("eng"));
  });
});

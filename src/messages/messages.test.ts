import { describe, expect, it } from "vitest";
import { TOOLS } from "@/tools/registry";
import { ERROR_CODES } from "@/lib/errors";
import { CATEGORIES } from "@/tools/types";
import en from "./en.json";
import es from "./es.json";

/** Flattens a messages object into dotted keys ("tools.image-compress.name"). Arrays count as leaves. */
function keys(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return [prefix];
  return Object.entries(value).flatMap(([key, child]) => keys(child, prefix ? `${prefix}.${key}` : key));
}

function get(messages: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key], messages);
}

describe("translations", () => {
  it("has exactly the same keys in Spanish and English", () => {
    expect(keys(en).sort()).toEqual(keys(es).sort());
  });

  it("has no empty strings", () => {
    for (const messages of [es, en]) {
      for (const key of keys(messages)) expect(get(messages, key), key).not.toBe("");
    }
  });

  it.each([
    ["es", es],
    ["en", en],
  ])("has every text the registry needs (%s)", (_, messages) => {
    for (const tool of TOOLS) {
      for (const field of ["name", "short", "keywords"]) {
        expect(get(messages, `tools.${tool.id}.${field}`), `${tool.id}.${field}`).toBeTypeOf("string");
      }
      if (tool.status === "available") {
        for (const field of ["metaTitle", "metaDescription", "intro"]) {
          expect(get(messages, `tools.${tool.id}.${field}`), `${tool.id}.${field}`).toBeTypeOf("string");
        }
        // Landing pages borrow steps and FAQ from their parent tool.
        const content = "contentFrom" in tool ? tool.contentFrom : tool.id;
        expect(get(messages, `tools.${content}.steps`), `${content}.steps`).toHaveLength(3);
        expect((get(messages, `tools.${content}.faq`) as unknown[]).length).toBeGreaterThan(0);
      }
    }
    for (const category of CATEGORIES) expect(get(messages, `categories.${category}`)).toBeTypeOf("string");
    for (const code of ERROR_CODES) expect(get(messages, `errors.${code}`)).toBeTypeOf("string");
  });
});

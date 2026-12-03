import { xmpValue } from "./xmp";

/** IPTC digital source types that mean "made by generative AI". */
export const AI_SOURCE_TYPES = ["trainedAlgorithmicMedia", "compositeWithTrainedAlgorithmicMedia"] as const;

/** Generators that often name themselves in Software / CreatorTool / Credit fields. */
const KNOWN_GENERATORS: [RegExp, string][] = [
  [/dall[\s·.-]?e|openai|chatgpt|gpt-?4o|sora/i, "OpenAI (DALL·E / ChatGPT)"],
  [/midjourney/i, "Midjourney"],
  [/firefly/i, "Adobe Firefly"],
  [/gemini|imagen|nano[\s-]?banana|google ai/i, "Google (Gemini / Imagen)"],
  [/stable[\s-]?diffusion|stability ai|sdxl|comfyui|automatic1111/i, "Stable Diffusion"],
  [/flux|black forest labs/i, "FLUX"],
  [/ideogram/i, "Ideogram"],
  [/leonardo\.?ai/i, "Leonardo.Ai"],
  [/copilot|bing image creator|microsoft designer/i, "Microsoft (Copilot / Designer)"],
  [/\bgrok\b|\bxai\b/i, "xAI (Grok)"],
  [/runway/i, "Runway"],
  [/canva.*(dream|magic)/i, "Canva (Magic Media)"],
];

/** Name of a known AI generator mentioned in `text`, or null. */
export function matchGenerator(text: string | null | undefined): string | null {
  if (!text) return null;
  for (const [pattern, name] of KNOWN_GENERATORS) if (pattern.test(text)) return name;
  return null;
}

/** Normalizes "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia" to its last part. */
export function sourceTypeName(value: string | null | undefined): string | null {
  if (!value) return null;
  return value.trim().split("/").pop() ?? null;
}

export function isAiSourceType(value: string | null | undefined): boolean {
  const name = sourceTypeName(value);
  return name !== null && (AI_SOURCE_TYPES as readonly string[]).includes(name);
}

export interface XmpOriginHints {
  digitalSourceType: string | null;
  declaresAi: boolean;
  /** Fields that name a known generator, e.g. { field: "CreatorTool", value: "Adobe Firefly", generator: "Adobe Firefly" }. */
  generatorFields: { field: string; value: string; generator: string }[];
}

/** Origin hints from XMP plus already-parsed Software / Credit fields. */
export function originHints(xmp: string | null, extra: Record<string, string | null | undefined>): XmpOriginHints {
  const digitalSourceType = xmp ? sourceTypeName(xmpValue(xmp, "Iptc4xmpExt:DigitalSourceType")) : null;
  const fields: Record<string, string | null | undefined> = {
    ...extra,
    CreatorTool: xmp ? xmpValue(xmp, "xmp:CreatorTool") : null,
    Credit: (xmp ? xmpValue(xmp, "photoshop:Credit") : null) ?? extra.Credit,
  };
  const generatorFields = Object.entries(fields).flatMap(([field, value]) => {
    const generator = matchGenerator(value);
    return value && generator ? [{ field, value, generator }] : [];
  });
  return { digitalSourceType, declaresAi: isAiSourceType(digitalSourceType), generatorFields };
}

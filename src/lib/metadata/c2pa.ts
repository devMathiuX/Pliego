"use client";

import type { C2pa } from "@contentauth/c2pa-web";
import c2paPackage from "@contentauth/c2pa-web/package.json";
import { isAiSourceType, sourceTypeName } from "./ai-origin";

/** Result of reading Content Credentials (C2PA) from a file. */
export interface ContentCredentials {
  /** Trusted: valid signature from a certificate on the C2PA trust list. Valid: valid but unknown signer. */
  validation: "Trusted" | "Valid" | "Invalid";
  signer: string | null;
  signedAt: Date | null;
  /** App or service that created the credentials (e.g. "Adobe Photoshop", "OpenAI"). */
  generator: string | null;
  title: string | null;
  actions: { action: string; when: Date | null; software: string | null; digitalSourceType: string | null }[];
  declaresAi: boolean;
  /** Number of earlier manifests (ingredients edited into this file). */
  ingredients: number;
}

let instance: Promise<C2pa> | null = null;

/** The C2PA SDK (≈9 MB of WASM) is created once, on first use, from Pliego's own domain. */
function getC2pa(): Promise<C2pa> {
  instance ??= import("@contentauth/c2pa-web").then(({ createC2pa }) =>
    createC2pa({ wasmSrc: `/vendor/c2pa-${c2paPackage.version}.wasm` }),
  );
  return instance;
}

const asText = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const asDate = (value: unknown) => {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * Reads and validates Content Credentials. Returns null when the file has none.
 * Signatures are checked against the official C2PA trust list (bundled in /public/c2pa).
 */
export async function readContentCredentials(file: Blob): Promise<ContentCredentials | null> {
  const c2pa = await getC2pa();
  const { Reader, Context } = await import("@contentauth/c2pa-web");
  const origin = window.location.origin;
  const context = new Context({
    verify: { verifyTrust: true },
    trust: { trustAnchors: `${origin}/c2pa/C2PA-TRUST-LIST.pem` },
    tsaTrust: { trustAnchors: `${origin}/c2pa/C2PA-TSA-TRUST-LIST.pem` },
  });

  const reader = await Reader.fromBlob(c2pa, file.type || undefined, file, context);
  if (!reader) return null;
  try {
    const store = await reader.manifestStore();
    const activeLabel = store.active_manifest;
    const manifest = activeLabel ? store.manifests?.[activeLabel] : undefined;
    if (!manifest) return null;

    const actions: ContentCredentials["actions"] = [];
    for (const assertion of manifest.assertions ?? []) {
      if (!String(assertion.label).startsWith("c2pa.actions")) continue;
      const list = (assertion.data as { actions?: unknown[] } | undefined)?.actions ?? [];
      for (const raw of list) {
        const item = raw as Record<string, unknown>;
        const agent = item.softwareAgent;
        actions.push({
          action: asText(item.action) ?? "c2pa.unknown",
          when: asDate(item.when),
          software:
            asText(agent) ?? asText((agent as Record<string, unknown> | undefined)?.name) ?? null,
          digitalSourceType: sourceTypeName(asText(item.digitalSourceType)),
        });
      }
    }

    const generatorInfo = manifest.claim_generator_info?.[0];
    const generator =
      asText(generatorInfo?.name) ?? asText((manifest as Record<string, unknown>).claim_generator) ?? null;
    const signature = manifest.signature_info;
    const validation = store.validation_state === "Trusted" || store.validation_state === "Valid" ? store.validation_state : "Invalid";

    return {
      validation,
      signer: asText(signature?.common_name) ?? asText(signature?.issuer),
      signedAt: asDate(signature?.time),
      generator,
      title: asText(manifest.title),
      actions,
      declaresAi: actions.some((action) => isAiSourceType(action.digitalSourceType)),
      ingredients: manifest.ingredients?.length ?? 0,
    };
  } finally {
    await reader.free();
  }
}

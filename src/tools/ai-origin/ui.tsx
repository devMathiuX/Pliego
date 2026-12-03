"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { BadgeCheck, CircleHelp, Info, Sparkles, X } from "lucide-react";
import { Dropzone } from "@/components/dropzone/dropzone";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { toErrorCode, type ErrorCode } from "@/lib/errors";
import { readContentCredentials, type ContentCredentials } from "@/lib/metadata/c2pa";
import { matchGenerator, originHints, type XmpOriginHints } from "@/lib/metadata/ai-origin";
import { readImageMetadata } from "@/lib/metadata/read";

const ACCEPT =
  "image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,video/mp4,.jpg,.jpeg,.png,.webp,.avif,.heic,.heif,.mp4";

type Verdict = "ai" | "credentials" | "none";

interface Analysis {
  verdict: Verdict;
  credentials: ContentCredentials | null;
  hints: XmpOriginHints;
  /** C2PA failed to load or read (the XMP check still ran). */
  credentialsError: boolean;
}

interface Entry {
  id: string;
  file: File;
  analysis?: Analysis;
  error?: ErrorCode;
}

let counter = 0;

/** Read-only: nothing is modified and nothing is uploaded. */
async function analyze(file: File, locale: string): Promise<Analysis> {
  let credentials: ContentCredentials | null = null;
  let credentialsError = false;
  try {
    credentials = await readContentCredentials(file);
  } catch (error) {
    if (process.env.NODE_ENV !== "production") console.error(error);
    credentialsError = true;
  }
  const metadata = file.type.startsWith("video/") ? null : await readImageMetadata(file, locale).catch(() => null);
  const field = (key: string) => metadata?.fields.find((f) => f.key === key)?.value ?? null;
  let xmp = metadata?.xmp ?? null;
  if (!metadata) {
    const { findXmp } = await import("@/lib/metadata/xmp");
    xmp = findXmp(new Uint8Array(await file.slice(0, 16_000_000).arrayBuffer()));
  }
  const hints = originHints(xmp, { Software: field("Software"), Credit: field("Credit"), Artist: field("Artist") });

  // AI if the credentials say so (IPTC source type on an action) or were issued by a known generator.
  const aiByCredentials =
    credentials !== null && (credentials.declaresAi || matchGenerator(credentials.generator) !== null);
  const verdict: Verdict =
    aiByCredentials || hints.declaresAi || hints.generatorFields.length > 0
      ? "ai"
      : credentials
        ? "credentials"
        : "none";
  return { verdict, credentials, hints, credentialsError };
}

export default function AiOriginTool() {
  const t = useTranslations("aiOrigin");
  const tErrors = useTranslations("errors");
  const locale = useLocale();
  const [entries, setEntries] = useState<Entry[]>([]);

  function add(files: File[], rejected: { file: File; error: ErrorCode }[]) {
    const fresh = files.map((file) => ({ id: `a${counter++}`, file }));
    setEntries((list) => [
      ...fresh,
      ...rejected.map(({ file, error }) => ({ id: `a${counter++}`, file, error })),
      ...list,
    ]);
    for (const entry of fresh) {
      analyze(entry.file, locale)
        .then((analysis) => setEntries((list) => list.map((e) => (e.id === entry.id ? { ...e, analysis } : e))))
        .catch((error: unknown) =>
          setEntries((list) => list.map((e) => (e.id === entry.id ? { ...e, error: toErrorCode(error) } : e))),
        );
    }
  }

  return (
    <div className="space-y-6">
      <div role="note" className="flex gap-3 rounded-xl border bg-surface p-4 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <p>{t("synthIdNotice")}</p>
      </div>
      <Dropzone accept={ACCEPT} fileKind="video" formatsLabel="JPG, PNG, WebP, AVIF, HEIC, MP4" onFiles={add} />
      <div aria-live="polite" className="space-y-4">
        {entries.map((entry) => (
          <article key={entry.id} className="space-y-4 rounded-xl border bg-surface p-4 sm:p-5">
            <header className="flex items-start justify-between gap-3">
              <h2 className="min-w-0 truncate font-medium">{entry.file.name}</h2>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("close", { name: entry.file.name })}
                onClick={() => setEntries((list) => list.filter((e) => e.id !== entry.id))}
              >
                <X />
              </Button>
            </header>
            {entry.error && <p className="text-sm text-destructive">{tErrors(entry.error)}</p>}
            {!entry.error && !entry.analysis && <p className="text-sm text-muted-foreground">{t("analyzing")}</p>}
            {entry.analysis && <Result analysis={entry.analysis} />}
          </article>
        ))}
      </div>
    </div>
  );
}

const VERDICT_STYLE: Record<Verdict, { icon: typeof Sparkles; className: string }> = {
  ai: { icon: Sparkles, className: "border-warning/40 bg-warning/5 text-warning-text" },
  credentials: { icon: BadgeCheck, className: "border-primary/30 bg-primary/5 text-primary-text" },
  none: { icon: CircleHelp, className: "border-border bg-muted text-foreground" },
};

function Result({ analysis }: { analysis: Analysis }) {
  const t = useTranslations("aiOrigin");
  const locale = useLocale();
  const { verdict, credentials, hints } = analysis;
  const { icon: Icon, className } = VERDICT_STYLE[verdict];
  const date = (value: Date | null) =>
    value ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(value) : null;
  // Message keys can't contain dots, so "c2pa.created" is stored as "c2pa_created".
  const actionLabel = (action: string) => {
    const key = `actions.${action.replace(/\./g, "_")}`;
    return t.has(key) ? t(key) : action.replace(/^c2pa\./, "");
  };

  return (
    <div className="space-y-4">
      <div className={cn("flex gap-3 rounded-lg border p-4", className)}>
        <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">{t(`verdict.${verdict}`)}</p>
          <p className="mt-1 text-sm text-foreground">{t(`verdictDetail.${verdict}`)}</p>
        </div>
      </div>

      {credentials && (
        <section className="space-y-2">
          <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{t("credentialsTitle")}</h3>
          <dl className="divide-y rounded-lg border text-sm">
            <Row label={t("signature")}>
              <span
                className={cn(
                  "font-medium",
                  credentials.validation === "Trusted" && "text-primary-text",
                  credentials.validation === "Invalid" && "text-destructive",
                  credentials.validation === "Valid" && "text-warning-text",
                )}
              >
                {t(`validation.${credentials.validation}`)}
              </span>
            </Row>
            {credentials.signer && <Row label={t("signer")}>{credentials.signer}</Row>}
            {credentials.signedAt && <Row label={t("signedAt")}>{date(credentials.signedAt)}</Row>}
            {credentials.generator && <Row label={t("generator")}>{credentials.generator}</Row>}
            {credentials.ingredients > 0 && <Row label={t("ingredients")}>{credentials.ingredients}</Row>}
          </dl>
          {credentials.actions.length > 0 && (
            <>
              <h3 className="pt-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">{t("history")}</h3>
              <ol className="divide-y rounded-lg border text-sm">
                {credentials.actions.map((action, index) => (
                  <li key={index} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2">
                    <span className="font-medium">{actionLabel(action.action)}</span>
                    {action.digitalSourceType && (
                      <span className={cn("text-xs", action.digitalSourceType.includes("trainedAlgorithmic") ? "text-warning-text" : "text-muted-foreground")}>
                        {t.has(`sourceTypes.${action.digitalSourceType}`) ? t(`sourceTypes.${action.digitalSourceType}`) : action.digitalSourceType}
                      </span>
                    )}
                    {action.software && <span className="text-xs text-muted-foreground">{action.software}</span>}
                    {action.when && <span className="ml-auto font-mono text-xs text-muted-foreground">{date(action.when)}</span>}
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      )}

      {(hints.digitalSourceType || hints.generatorFields.length > 0) && (
        <section className="space-y-2">
          <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{t("metadataTitle")}</h3>
          <dl className="divide-y rounded-lg border text-sm">
            {hints.digitalSourceType && (
              <Row label="DigitalSourceType">
                {t.has(`sourceTypes.${hints.digitalSourceType}`) ? t(`sourceTypes.${hints.digitalSourceType}`) : hints.digitalSourceType}
              </Row>
            )}
            {hints.generatorFields.map((field) => (
              <Row key={field.field} label={field.field}>
                {field.value} <span className="text-warning-text">({field.generator})</span>
              </Row>
            ))}
          </dl>
        </section>
      )}
      {analysis.credentialsError && <p className="text-xs text-muted-foreground">{t("credentialsError")}</p>}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 px-3 py-2 sm:grid-cols-[10rem_1fr]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

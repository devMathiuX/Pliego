"use client";

import { useTranslations } from "next-intl";
import { AlertCircle } from "lucide-react";
import type { ErrorCode } from "@/lib/errors";

export function ErrorNote({ error }: { error: ErrorCode | null | undefined }) {
  const t = useTranslations("errors");
  if (!error) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-surface p-4 text-sm">
      <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
      {t(error)}
    </p>
  );
}

"use client";

import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { FileText, X } from "lucide-react";
import { Dropzone } from "@/components/dropzone/dropzone";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/format-bytes";
import type { ErrorCode } from "@/lib/errors";
import type { FileKind } from "@/lib/limits";

/**
 * One-file input: a dropzone until a file is chosen, then a card with its name,
 * size and a button to change it.
 */
export function SingleFile({
  file,
  onFile,
  accept,
  fileKind,
  formatsLabel,
  detail,
  onError,
}: {
  file: File | null;
  onFile: (file: File | null) => void;
  accept: string;
  fileKind: FileKind;
  formatsLabel: string;
  detail?: ReactNode;
  onError?: (error: ErrorCode) => void;
}) {
  const t = useTranslations("task");
  const locale = useLocale();

  if (!file) {
    return (
      <Dropzone
        accept={accept}
        fileKind={fileKind}
        formatsLabel={formatsLabel}
        multiple={false}
        onFiles={(accepted, rejected) => {
          if (accepted[0]) onFile(accepted[0]);
          else if (rejected[0]) onError?.(rejected[0].error);
        }}
      />
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-xl border bg-surface p-3">
      <FileText aria-hidden="true" className="size-6 shrink-0 text-primary-text" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{file.name}</p>
        <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
          <span className="font-mono">{formatBytes(file.size, locale)}</span>
          {detail}
        </p>
      </div>
      <Button variant="ghost" size="sm" onClick={() => onFile(null)}>
        <X aria-hidden="true" />
        {t("changeFile")}
      </Button>
    </div>
  );
}

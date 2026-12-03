"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RejectedFile } from "@/components/file-queue/use-file-queue";
import { matchesAccept } from "@/lib/accept";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format-bytes";
import { detectDevice, getSizeLimit, type FileKind } from "@/lib/limits";

interface DropzoneProps {
  accept: string;
  fileKind: FileKind;
  multiple?: boolean;
  /** Short list of formats shown to people, e.g. "JPG, PNG, WebP, AVIF". */
  formatsLabel: string;
  onFiles: (accepted: File[], rejected: RejectedFile[]) => void;
}

/**
 * File input with three ways in: drag and drop, the "Choose files" button
 * (native picker, which on phones offers gallery and camera) and Ctrl+V / ⌘V.
 * Files are checked against `accept` and the device's size limit before they reach the queue.
 */
export function Dropzone({ accept, fileKind, multiple = true, formatsLabel, onFiles }: DropzoneProps) {
  const t = useTranslations("dropzone");
  const locale = useLocale();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  // Desktop limit during SSR; refined on the client once the device is known.
  const [limit, setLimit] = useState(() => getSizeLimit(fileKind, { isMobile: false }));

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the device is only known after hydration
    setLimit(getSizeLimit(fileKind, detectDevice()));
  }, [fileKind]);

  const handleFilesRef = useRef<(files: File[]) => void>(() => {});
  useEffect(() => {
    handleFilesRef.current = (files: File[]) => {
      const list = multiple ? files : files.slice(0, 1);
      const accepted: File[] = [];
      const rejected: RejectedFile[] = [];
      for (const file of list) {
        if (!matchesAccept(file, accept)) rejected.push({ file, error: "unsupportedType" });
        else if (file.size > limit) rejected.push({ file, error: "tooLarge" });
        else accepted.push(file);
      }
      if (list.length > 0) onFiles(accepted, rejected);
    };
  });

  // Paste from the clipboard anywhere on the page (unless typing in a field).
  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;
      const files = Array.from(event.clipboardData?.files ?? []);
      if (files.length === 0) return;
      event.preventDefault();
      handleFilesRef.current(files);
    }
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    handleFilesRef.current(Array.from(event.dataTransfer.files));
  }

  return (
    <div
      onDragEnter={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
      className={cn(
        "flex flex-col items-center gap-3 rounded-xl border-2 border-dashed bg-surface px-4 py-10 text-center transition-colors sm:py-14",
        dragging && "border-primary bg-primary/5",
      )}
    >
      <div className="flex size-12 items-center justify-center rounded-full bg-muted">
        <Upload className="size-5 text-muted-foreground" aria-hidden="true" />
      </div>
      <p className="text-base font-medium">
        <span className="[@media(pointer:coarse)]:hidden">{t("dragHere")}</span>
        <span className="hidden [@media(pointer:coarse)]:inline">{t("tapToChoose")}</span>
      </p>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(event) => {
          handleFilesRef.current(Array.from(event.target.files ?? []));
          event.target.value = ""; // allow choosing the same file again
        }}
      />
      <Button size="lg" onClick={() => inputRef.current?.click()}>
        {t("choose")}
      </Button>
      <p className="text-sm text-muted-foreground [@media(pointer:coarse)]:hidden">
        {t("paste")}
      </p>
      <p className="text-xs text-muted-foreground">
        {t("limits", { formats: formatsLabel, size: formatBytes(limit, locale) })}
      </p>
    </div>
  );
}

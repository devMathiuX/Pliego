"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Download } from "lucide-react";
import { Dropzone } from "@/components/dropzone/dropzone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { downloadBlob } from "@/lib/download";
import { toErrorCode, type ErrorCode } from "@/lib/errors";
import { EMPTY_FIELDS, readEditableFields, writeImageFields, type EditableFields } from "@/lib/metadata/edit";

const ACCEPT = "image/jpeg,image/png,.jpg,.jpeg,.png";
const FIELDS: (keyof EditableFields)[] = ["title", "description", "author", "copyright", "date"];

export default function MetadataEditTool() {
  const t = useTranslations("metadata");
  const tErrors = useTranslations("errors");
  const [file, setFile] = useState<File | null>(null);
  const [fields, setFields] = useState<EditableFields>(EMPTY_FIELDS);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [saving, setSaving] = useState(false);

  async function open(files: File[], rejected: { error: ErrorCode }[]) {
    setError(rejected[0]?.error ?? null);
    const next = files[0];
    if (!next) return;
    setFile(next);
    setFields(await readEditableFields(new Uint8Array(await next.arrayBuffer())));
  }

  async function save() {
    if (!file) return;
    setSaving(true);
    setError(null);
    try {
      const bytes = await writeImageFields(new Uint8Array(await file.arrayBuffer()), fields);
      downloadBlob(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: file.type }), file.name);
    } catch (cause) {
      setError(toErrorCode(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <Dropzone accept={ACCEPT} fileKind="image" multiple={false} formatsLabel="JPG, PNG" onFiles={open} />
      {error && <p className="text-sm text-destructive" role="alert">{tErrors(error)}</p>}
      {file && (
        <form
          className="space-y-4 rounded-xl border bg-surface p-4 sm:p-5"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <h2 className="truncate font-medium">{file.name}</h2>
          {FIELDS.map((key) => (
            <label key={key} className="block space-y-2">
              <span className="text-sm font-medium">{t(`editFields.${key}`)}</span>
              {key === "description" ? (
                <textarea
                  value={fields[key]}
                  rows={3}
                  maxLength={2000}
                  onChange={(event) => setFields({ ...fields, [key]: event.target.value })}
                  className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-base md:text-sm"
                />
              ) : (
                <Input
                  type={key === "date" ? "datetime-local" : "text"}
                  value={fields[key]}
                  maxLength={500}
                  onChange={(event) => setFields({ ...fields, [key]: event.target.value })}
                />
              )}
            </label>
          ))}
          <p className="text-xs text-muted-foreground">{t("editHint")}</p>
          <Button type="submit" disabled={saving}>
            <Download aria-hidden="true" />
            {t("saveAndDownload")}
          </Button>
        </form>
      )}
    </div>
  );
}

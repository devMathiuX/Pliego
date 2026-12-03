"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { FileArchive, FolderOpen, X } from "lucide-react";
import { transfer } from "comlink";
import { Dropzone } from "@/components/dropzone/dropzone";
import { Choice } from "@/components/image-tool/controls";
import { OutputFiles, type OutputFile } from "@/components/task/output-files";
import { ErrorNote } from "@/components/task/error-note";
import { TaskStatus } from "@/components/task/task-status";
import { useTask } from "@/components/task/use-task";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { archivePath, useArchiveWorker } from "@/lib/archive/client";
import type { ErrorCode } from "@/lib/errors";
import { dedupeFileNames } from "@/lib/file-name";
import { formatBytes } from "@/lib/format-bytes";
import { detectDevice, getSizeLimit } from "@/lib/limits";
import { readBytes, withAbort } from "@/lib/pdf/client";

type Level = "0" | "6" | "9";

export default function ZipCreateTool() {
  const t = useTranslations("archive");
  const tQueue = useTranslations("queue");
  const locale = useLocale();
  const worker = useArchiveWorker();
  const folderInput = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<{ path: string; file: File }[]>([]);
  const [rejected, setRejected] = useState<ErrorCode | null>(null);
  const [name, setName] = useState("");
  const [level, setLevel] = useState<Level>("6");
  const task = useTask<OutputFile>();
  const total = files.reduce((sum, item) => sum + item.file.size, 0);
  const limit = getSizeLimit("archive", detectDevice());

  function add(list: File[]) {
    task.reset();
    const next = [...files, ...list.map((file) => ({ path: archivePath(file), file }))];
    if (next.reduce((sum, item) => sum + item.file.size, 0) > limit) {
      setRejected("tooLarge");
      return;
    }
    setFiles(next);
  }

  function create() {
    void task.run(({ signal, onProgress }) =>
      withAbort(worker, signal, async () => {
        const paths = dedupeFileNames(files.map((item) => item.path));
        const entries = [];
        for (const [index, item] of files.entries()) {
          entries.push({ path: paths[index] ?? item.path, bytes: await readBytes(item.file) });
          onProgress(((index + 1) / files.length) * 0.3);
        }
        const zip = await worker.api.create(transfer(entries, entries.map((entry) => entry.bytes.buffer)), Number(level) as 0 | 6 | 9);
        worker.releaseLater();
        const base = name.trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\.zip$/i, "") || t("defaultName");
        return { name: `${base}.zip`, blob: new Blob([zip as Uint8Array<ArrayBuffer>], { type: "application/zip" }), detail: <span>{t("fileCount", { count: files.length })}</span> };
      }),
    );
  }

  return (
    <div className="space-y-6">
      <Dropzone accept="" fileKind="archive" formatsLabel={t("anyFile")} onFiles={(accepted, rejectedFiles) => {
        setRejected(rejectedFiles[0]?.error ?? null);
        add(accepted);
      }} />
      <div>
        <input
          ref={folderInput}
          type="file"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          // Lets people pick a whole folder; paths inside it are kept in the ZIP.
          {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
          onChange={(event) => {
            add(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
        <Button variant="outline" onClick={() => folderInput.current?.click()}>
          <FolderOpen aria-hidden="true" />
          {t("chooseFolder")}
        </Button>
      </div>
      <ErrorNote error={rejected} />

      {files.length > 0 && (
        <>
          <section aria-label={t("contents")} className="space-y-2">
            <p className="text-sm text-muted-foreground">
              {t("fileCount", { count: files.length })} · <span className="font-mono">{formatBytes(total, locale)}</span>
            </p>
            <ul className="max-h-72 divide-y overflow-auto rounded-xl border bg-surface">
              {files.map((item, index) => (
                <li key={`${item.path}-${index}`} className="flex items-center gap-2 px-3 py-1.5">
                  <span className="min-w-0 flex-1 truncate font-mono text-xs">{item.path}</span>
                  <span className="font-mono text-xs text-muted-foreground">{formatBytes(item.file.size, locale)}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-9"
                    aria-label={tQueue("remove", { name: item.path })}
                    onClick={() => {
                      task.reset();
                      setFiles((current) => current.filter((_, other) => other !== index));
                    }}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          </section>
          <section aria-label={t("options")} className="space-y-5 rounded-xl border bg-surface p-4 sm:p-5">
            <div className="space-y-2">
              <label htmlFor="zip-name" className="text-sm font-medium">
                {t("zipName")}
              </label>
              <Input id="zip-name" value={name} onChange={(event) => setName(event.target.value)} placeholder={t("defaultName")} autoComplete="off" />
            </div>
            <Choice<Level>
              label={t("compression")}
              value={level}
              onChange={setLevel}
              options={[
                { value: "0", label: t("levels.store") },
                { value: "6", label: t("levels.normal") },
                { value: "9", label: t("levels.max") },
              ]}
              hint={t("compressionHint")}
            />
          </section>
          <Button size="lg" className="w-full sm:w-auto" disabled={task.busy} onClick={create}>
            <FileArchive aria-hidden="true" />
            {t("createZip")}
          </Button>
        </>
      )}
      <TaskStatus state={task.state} onCancel={task.cancel} label={t("creating")} />
      {task.state.status === "done" && <OutputFiles files={[task.state.result]} zipName={tQueue("zipName")} />}
    </div>
  );
}

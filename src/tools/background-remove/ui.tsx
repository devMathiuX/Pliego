"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { proxy } from "comlink";
import { BatchTool } from "@/components/batch-tool/batch-tool";
import { Choice } from "@/components/image-tool/controls";
import type { QueueItem } from "@/components/file-queue/use-file-queue";
import type { BackgroundWorkerApi } from "@/lib/background/background.worker";
import { withAbort } from "@/lib/pdf/client";
import { useObjectUrl } from "@/lib/use-object-url";
import { shapeOf, usePref } from "@/lib/use-pref";
import { VENDOR } from "@/lib/vendor";
import { WorkerHandle } from "@/lib/worker-client";

const ACCEPT = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";
type Mode = "transparent" | "white" | "color";
const DEFAULTS = { mode: "transparent" as Mode, color: "#10b981" };

const checkerboard = {
  backgroundImage: "conic-gradient(#d6d3d1 25%, #fafaf9 0 50%, #d6d3d1 0 75%, #fafaf9 0)",
  backgroundSize: "20px 20px",
};

function Preview({ item }: { item: QueueItem }) {
  const t = useTranslations("background");
  const before = useObjectUrl(item.file);
  const after = useObjectUrl(item.result?.blob);
  if (!before || !after) return null;
  return (
    <section aria-labelledby="bg-preview" className="space-y-3">
      <h2 id="bg-preview" className="text-base font-semibold">
        {t("preview")}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <figure className="space-y-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
          <img src={before} alt={t("original")} className="max-h-96 w-full rounded-xl border object-contain" />
          <figcaption className="text-xs text-muted-foreground">{t("original")}</figcaption>
        </figure>
        <figure className="space-y-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
          <img src={after} alt={t("result")} style={checkerboard} className="max-h-96 w-full rounded-xl border object-contain" />
          <figcaption className="text-xs text-muted-foreground">{t("result")}</figcaption>
        </figure>
      </div>
    </section>
  );
}

export default function BackgroundRemoveTool() {
  const t = useTranslations("background");
  const colorId = useId();
  const [worker] = useState(
    () => new WorkerHandle<BackgroundWorkerApi>(() => new Worker(new URL("../../lib/background/background.worker.ts", import.meta.url), { type: "module" }), 120_000),
  );
  useEffect(() => () => worker.terminate(), [worker]);
  const [options, setOptions] = usePref("background-remove:options", DEFAULTS, shapeOf(DEFAULTS));
  const background = options.mode === "transparent" ? null : options.mode === "white" ? "#ffffff" : options.color;

  return (
    <BatchTool
      accept={ACCEPT}
      fileKind="image"
      formatsLabel="JPG, PNG, WebP"
      selectable
      optionsKey={`${options.mode}-${options.color}`}
      onIdle={() => worker.releaseLater()}
      options={
        <>
          <Choice<Mode>
            label={t("background")}
            value={options.mode}
            onChange={(mode) => setOptions({ mode })}
            options={[
              { value: "transparent", label: t("transparent") },
              { value: "white", label: t("white") },
              { value: "color", label: t("color") },
            ]}
            hint={options.mode === "transparent" ? t("transparentHint") : t("colorHint")}
          />
          {options.mode === "color" && (
            <div className="flex items-center gap-3">
              <label htmlFor={colorId} className="text-sm font-medium">
                {t("pickColor")}
              </label>
              <input
                id={colorId}
                type="color"
                value={options.color}
                onChange={(event) => setOptions({ color: event.target.value })}
                className="h-11 w-20 cursor-pointer rounded-lg border border-input bg-surface p-1"
              />
            </div>
          )}
          <p className="text-xs text-muted-foreground">{t("modelNote")}</p>
        </>
      }
      processor={(file, { signal, onProgress }) =>
        withAbort(worker, signal, async () => {
          const bytes = await worker.api.remove(
            file,
            { publicPath: `${window.location.origin}${VENDOR.backgroundRemoval}`, background },
            proxy(onProgress),
          );
          const extension = background ? "jpg" : "png";
          return {
            name: `${file.name.replace(/\.[^.]+$/, "")}${t("suffix")}.${extension}`,
            blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: background ? "image/jpeg" : "image/png" }),
          };
        })
      }
    >
      {(_queue, selected) => selected?.result && <Preview item={selected} />}
    </BatchTool>
  );
}

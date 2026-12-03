"use client";

import { useTranslations } from "next-intl";
import { proxy } from "comlink";
import { BatchTool } from "@/components/batch-tool/batch-tool";
import { Choice } from "@/components/image-tool/controls";
import { PDF_ACCEPT, outputName, readBytes, useGhostscriptWorker, withAbort } from "@/lib/pdf/client";
import type { CompressionLevel } from "@/lib/pdf/ghostscript.worker";
import { usePref } from "@/lib/use-pref";

const LEVELS: CompressionLevel[] = ["light", "balanced", "strong"];
const isLevel = (value: unknown): value is CompressionLevel => LEVELS.includes(value as CompressionLevel);

export default function PdfCompressTool() {
  const t = useTranslations("pdf");
  const worker = useGhostscriptWorker();
  const [level, setLevel] = usePref<CompressionLevel>("pdf-compress:level", "balanced", isLevel);

  return (
    <BatchTool
      accept={PDF_ACCEPT}
      fileKind="pdf"
      formatsLabel="PDF"
      showSaved
      optionsKey={level}
      onIdle={() => worker.releaseLater()}
      options={
        <Choice<CompressionLevel>
          label={t("compressionLevel")}
          value={level}
          onChange={setLevel}
          options={LEVELS.map((value) => ({ value, label: t(`levels.${value}`) }))}
          hint={t(`levelHints.${level}`)}
        />
      }
      processor={(file, { signal, onProgress }) =>
        withAbort(worker, signal, async () => {
          const bytes = await worker.api.compress(await readBytes(file), level, proxy(onProgress));
          // Never hand back a bigger file.
          if (bytes.length >= file.size) return { name: file.name, blob: file, note: "keptOriginal" };
          return { name: outputName(file.name, t("compressedSuffix")), blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }) };
        })
      }
      renderDetails={(item) => item.result?.note === "keptOriginal" && <span>{t("alreadySmall")}</span>}
    />
  );
}

"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { BatchTool } from "@/components/batch-tool/batch-tool";
import { PasswordField } from "@/components/pdf/password-field";
import { PDF_ACCEPT, outputName, readBytes, usePdfWorker, withAbort } from "@/lib/pdf/client";

export default function PdfUnlockTool() {
  const t = useTranslations("pdf");
  const worker = usePdfWorker();
  const [password, setPassword] = useState("");

  return (
    <BatchTool
      accept={PDF_ACCEPT}
      fileKind="pdf"
      formatsLabel="PDF"
      autoStart={false}
      startLabel={(count) => t("unlockCount", { count })}
      onIdle={() => worker.releaseLater()}
      options={
        <PasswordField
          label={t("currentPassword")}
          value={password}
          onChange={setPassword}
          autoComplete="off"
          hint={t("unlockHint")}
        />
      }
      processor={(file, { signal }) =>
        withAbort(worker, signal, async () => {
          const bytes = await worker.api.unlock(await readBytes(file), password);
          return { name: outputName(file.name, t("unlockedSuffix")), blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }) };
        })
      }
    />
  );
}

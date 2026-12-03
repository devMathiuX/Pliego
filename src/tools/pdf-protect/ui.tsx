"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { BatchTool } from "@/components/batch-tool/batch-tool";
import { PasswordField } from "@/components/pdf/password-field";
import { PDF_ACCEPT, outputName, readBytes, usePdfWorker, withAbort } from "@/lib/pdf/client";

export default function PdfProtectTool() {
  const t = useTranslations("pdf");
  const worker = usePdfWorker();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const mismatch = confirm !== "" && confirm !== password;
  const ready = password.length > 0 && password === confirm;

  return (
    <BatchTool
      accept={PDF_ACCEPT}
      fileKind="pdf"
      formatsLabel="PDF"
      autoStart={false}
      canStart={ready}
      startLabel={(count) => (ready ? t("protectCount", { count }) : t("typePasswordFirst"))}
      onIdle={() => worker.releaseLater()}
      options={
        <div className="grid gap-4 sm:grid-cols-2">
          <PasswordField label={t("password")} value={password} onChange={setPassword} />
          <PasswordField
            label={t("confirmPassword")}
            value={confirm}
            onChange={setConfirm}
            invalid={mismatch}
            hint={mismatch ? t("passwordMismatch") : t("passwordHint")}
          />
        </div>
      }
      processor={(file, { signal }) =>
        withAbort(worker, signal, async () => {
          const bytes = await worker.api.protect(await readBytes(file), password);
          return { name: outputName(file.name, t("protectedSuffix")), blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }) };
        })
      }
      renderDetails={(item) => item.status === "done" && <span>{t("aes256")}</span>}
    />
  );
}

"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { CloudUpload } from "lucide-react";
import { BatchTool } from "@/components/batch-tool/batch-tool";
import { OFFICE_ACCEPT } from "@/lib/office/formats";
import { convertOfficeToPdf } from "@/lib/office/client";

export default function OfficeToPdfTool() {
  const t = useTranslations("office");
  const [waking, setWaking] = useState(false);

  return (
    <BatchTool
      accept={OFFICE_ACCEPT}
      fileKind="office"
      formatsLabel="Word, Excel, PowerPoint, OpenDocument, RTF"
      autoStart={false}
      startLabel={(count) => t("uploadCount", { count })}
      options={
        <div className="flex items-start gap-3 rounded-lg border border-warning/40 p-3 text-sm">
          <CloudUpload aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning-text" />
          <div className="space-y-1">
            <p className="font-medium text-warning-text">{t("serverTitle")}</p>
            <p className="text-muted-foreground">{t("serverBody")}</p>
          </div>
        </div>
      }
      processor={async (file, { signal, onProgress }) => {
        try {
          const blob = await convertOfficeToPdf(file, { signal, onProgress, onWaking: setWaking });
          return { name: `${file.name.replace(/\.[^.]+$/, "")}.pdf`, blob };
        } finally {
          setWaking(false);
        }
      }}
    >
      {() =>
        waking && (
          <p role="status" className="rounded-xl border bg-surface p-3 text-sm text-muted-foreground">
            {t("waking")}
          </p>
        )
      }
    </BatchTool>
  );
}

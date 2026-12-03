"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { canUseThreads } from "@/lib/media/engine";

/** Explains the first download and whether ffmpeg runs with several threads. */
export function EngineNote() {
  const t = useTranslations("media");
  const [threads, setThreads] = useState<boolean | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- only known in the browser
  useEffect(() => setThreads(canUseThreads()), []);
  return (
    <p className="text-xs text-muted-foreground">
      {t("engineNote")} {threads === false && t("singleThread")}
    </p>
  );
}

"use client";

import { useTranslations } from "next-intl";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ErrorNote } from "./error-note";
import type { TaskState } from "./use-task";

/** Progress bar with a cancel button while a task runs; the error message if it failed. */
export function TaskStatus<T>({ state, onCancel, label }: { state: TaskState<T>; onCancel: () => void; label: string }) {
  const t = useTranslations("task");

  if (state.status === "running") {
    const percent = Math.round(state.progress * 100);
    return (
      <div className="space-y-2 rounded-xl border bg-surface p-4" role="status">
        <div className="flex items-center gap-3">
          <Loader2 aria-hidden="true" className="size-4 animate-spin text-primary-text" />
          <p className="flex-1 text-sm font-medium">{label}</p>
          <span className="font-mono text-sm text-muted-foreground">{percent > 0 ? `${percent}%` : ""}</span>
          <Button variant="ghost" size="sm" onClick={onCancel}>
            <X aria-hidden="true" />
            {t("cancel")}
          </Button>
        </div>
        <Progress value={percent} aria-label={label} />
      </div>
    );
  }

  if (state.status === "error") return <ErrorNote error={state.error} />;

  return null;
}

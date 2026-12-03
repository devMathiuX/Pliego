import { CloudUpload, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

/**
 * "Your files never leave your device" — or, for the few tools that need a server,
 * a clear warning shown before anything is processed.
 */
export function PrivacyBadge({ usesServer = false, className }: { usesServer?: boolean; className?: string }) {
  const t = useTranslations("privacy");
  const Icon = usesServer ? CloudUpload : ShieldCheck;
  return (
    <p
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm",
        usesServer ? "border-warning/40 text-warning-text" : "border-primary/30 text-primary-text",
        className,
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {usesServer ? t("server") : t("local")}
    </p>
  );
}

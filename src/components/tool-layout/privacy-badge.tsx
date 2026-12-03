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
        "inline-flex items-center gap-2 rounded-full border py-1 pr-3.5 pl-1 text-sm font-medium",
        usesServer
          ? "border-warning/40 text-warning-text"
          : "border-primary/40 bg-primary/10 text-primary-text",
        className,
      )}
    >
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full text-white",
          usesServer ? "bg-warning" : "bg-primary-hover",
        )}
      >
        <Icon className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
      </span>
      {usesServer ? t("server") : t("local")}
    </p>
  );
}

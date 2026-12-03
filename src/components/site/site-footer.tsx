import { useTranslations } from "next-intl";
import { ShieldCheck } from "lucide-react";
import { REPO_URL } from "@/lib/site";

export function SiteFooter() {
  const t = useTranslations("footer");
  return (
    <footer className="mt-16 border-t">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-primary-text" aria-hidden="true" />
          {t("promise")}
        </p>
        <a href={REPO_URL} className="underline-offset-4 hover:text-foreground hover:underline" rel="noopener">
          {t("source")}
        </a>
      </div>
    </footer>
  );
}

import { useLocale, useTranslations } from "next-intl";
import { ShieldCheck } from "lucide-react";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { PAGES } from "@/lib/pages";
import { REPO_URL } from "@/lib/site";

const linkClass = "inline-flex min-h-11 items-center underline-offset-4 hover:text-foreground hover:underline";

export function SiteFooter() {
  const t = useTranslations("footer");
  const locale = useLocale() as Locale;
  return (
    <footer className="mt-16 border-t">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2">
          <ShieldCheck className="size-4 shrink-0 text-primary-text" aria-hidden="true" />
          {t("promise")}
        </p>
        <nav aria-label={t("label")} className="flex flex-wrap gap-x-5">
          {PAGES.map((page) => (
            <Link key={page.id} href={`/${page.slug[locale]}`} className={linkClass}>
              {t(page.id)}
            </Link>
          ))}
          <a href={REPO_URL} className={linkClass} rel="noopener">
            {t("source")}
          </a>
        </nav>
      </div>
    </footer>
  );
}

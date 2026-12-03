"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "next-intl";
import { locales, type Locale } from "@/i18n/routing";
import { localizePath } from "@/tools/registry";

const NAMES: Record<Locale, string> = { es: "Español", en: "English" };

/** Link to the same page in the other language (tool slugs are translated too). */
export function LocaleSwitcher() {
  const locale = useLocale();
  const pathname = usePathname();
  const other = locales.find((l) => l !== locale) ?? "en";

  return (
    <NextLink
      href={localizePath(pathname, other)}
      hrefLang={other}
      lang={other}
      aria-label={NAMES[other]}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-2 font-mono text-sm font-medium uppercase hover:bg-muted"
    >
      {other}
    </NextLink>
  );
}

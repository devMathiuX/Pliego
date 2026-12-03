"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "next-intl";
import { locales, type Locale } from "@/i18n/routing";
import { isIsolatedPath } from "@/tools/isolation";
import { localizePath } from "@/tools/registry";

const NAMES: Record<Locale, string> = { es: "Español", en: "English" };

/** Link to the same page in the other language (tool slugs are translated too). */
export function LocaleSwitcher() {
  const locale = useLocale();
  const pathname = usePathname();
  const other = locales.find((l) => l !== locale) ?? "en";
  const href = localizePath(pathname, other);
  // Pages with cross-origin isolation need a full load to get their headers.
  const Anchor = isIsolatedPath(href) ? "a" : NextLink;

  return (
    <Anchor
      href={href}
      hrefLang={other}
      lang={other}
      // The visible code comes first so the accessible name contains it (WCAG 2.5.3).
      aria-label={`${other.toUpperCase()}, ${NAMES[other]}`}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-2 font-mono text-sm font-medium uppercase hover:bg-muted"
    >
      {other}
    </Anchor>
  );
}

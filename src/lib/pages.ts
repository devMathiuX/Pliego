import type { Locale } from "@/i18n/routing";

/** Static information pages, with translated slugs like the tools. Texts live in `pages.<id>`. */
export const PAGES = [
  { id: "privacy", slug: { es: "privacidad", en: "privacy" } },
  { id: "about", slug: { es: "acerca-de", en: "about" } },
] as const satisfies readonly { id: string; slug: Record<Locale, string> }[];

export type InfoPage = (typeof PAGES)[number];

export function getPageBySlug(locale: Locale, slug: string): InfoPage | undefined {
  return PAGES.find((page) => page.slug[locale] === slug);
}

export function pagePath(id: InfoPage["id"], locale: Locale): string {
  const page = PAGES.find((p) => p.id === id)!;
  return `/${locale}/${page.slug[locale]}`;
}

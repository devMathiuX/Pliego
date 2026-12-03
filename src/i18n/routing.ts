import { defineRouting } from "next-intl/routing";

export const locales = ["es", "en"] as const;
export type Locale = (typeof locales)[number];

export const routing = defineRouting({
  locales,
  defaultLocale: "es",
  // Every URL carries its locale (/es/..., /en/...). On the first visit to "/",
  // the proxy picks the locale from the Accept-Language header and remembers it in a cookie.
  localePrefix: "always",
  localeDetection: true,
});

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

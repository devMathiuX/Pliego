import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { SITE_URL } from "@/lib/site";
import { PAGES, pagePath } from "@/lib/pages";
import { availableTools, toolPath } from "@/tools/registry";

/** Generated from the tool registry: the home page, every available tool and the info pages, in every language. */
export default function sitemap(): MetadataRoute.Sitemap {
  const languages = (paths: Record<string, string>) =>
    Object.fromEntries(Object.entries(paths).map(([l, p]) => [l, `${SITE_URL}${p}`]));

  const home = routing.locales.map((locale) => ({
    url: `${SITE_URL}/${locale}`,
    changeFrequency: "monthly" as const,
    priority: 1,
    alternates: { languages: languages(Object.fromEntries(routing.locales.map((l) => [l, `/${l}`]))) },
  }));

  const tools = availableTools.flatMap((tool) =>
    routing.locales.map((locale) => ({
      url: `${SITE_URL}${toolPath(tool, locale)}`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
      alternates: {
        languages: languages(Object.fromEntries(routing.locales.map((l) => [l, toolPath(tool, l)]))),
      },
    })),
  );

  const pages = PAGES.flatMap((page) =>
    routing.locales.map((locale) => ({
      url: `${SITE_URL}${pagePath(page.id, locale)}`,
      changeFrequency: "yearly" as const,
      priority: 0.3,
      alternates: {
        languages: languages(Object.fromEntries(routing.locales.map((l) => [l, pagePath(page.id, l)]))),
      },
    })),
  );

  return [...home, ...tools, ...pages];
}

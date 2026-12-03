import { getTranslations } from "next-intl/server";
import { routing, type Locale } from "@/i18n/routing";
import { PAGES, getPageBySlug } from "@/lib/pages";
import { OG_SIZE, ogCard } from "@/lib/og/card";
import { availableTools, getToolBySlug } from "@/tools/registry";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Pliego";

export function generateStaticParams() {
  return routing.locales.flatMap((locale) =>
    [...availableTools, ...PAGES].map((entry) => ({ locale, tool: entry.slug[locale] })),
  );
}

export default async function Image({ params }: { params: Promise<{ locale: Locale; tool: string }> }) {
  const { locale, tool: slug } = await params;
  const tPrivacy = await getTranslations({ locale, namespace: "privacy" });
  const page = getPageBySlug(locale, slug);
  if (page) {
    const t = await getTranslations({ locale, namespace: `pages.${page.id}` });
    return ogCard({ title: t("title"), subtitle: t("metaDescription"), badge: tPrivacy("local") });
  }
  const tool = getToolBySlug(locale, slug)!;
  const t = await getTranslations({ locale, namespace: `tools.${tool.id}` });
  return ogCard({
    title: t("name"),
    subtitle: t("short"),
    badge: tool.usesServer ? tPrivacy("serverShort") : tPrivacy("local"),
  });
}

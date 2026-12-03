import { getTranslations } from "next-intl/server";
import { routing, type Locale } from "@/i18n/routing";
import { OG_SIZE, ogCard } from "@/lib/og/card";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Pliego";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function Image({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "home" });
  const tPrivacy = await getTranslations({ locale, namespace: "privacy" });
  return ogCard({ title: t("title"), subtitle: t("subtitle"), badge: tPrivacy("local") });
}

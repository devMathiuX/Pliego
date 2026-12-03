import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ToolSearch } from "@/components/home/tool-search";
import { PrivacyBadge } from "@/components/tool-layout/privacy-badge";
import { routing, type Locale } from "@/i18n/routing";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return {
    title: { absolute: t("title") },
    description: t("description"),
    alternates: {
      canonical: `/${locale}`,
      languages: {
        ...Object.fromEntries(routing.locales.map((l) => [l, `/${l}`])),
        "x-default": `/${routing.defaultLocale}`,
      },
    },
    openGraph: { title: t("title"), description: t("description"), type: "website", locale },
  };
}

export default async function HomePage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Home />;
}

function Home() {
  const t = useTranslations("home");
  return (
    <div className="space-y-12">
      <section className="relative isolate space-y-5 pt-4 text-center sm:pt-8">
        {/* Soft mint glow behind the title. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-8 -z-10 mx-auto h-80 max-w-3xl bg-[radial-gradient(ellipse_at_top,var(--hero-glow),transparent_65%)] sm:-top-12 sm:h-96"
        />
        <h1 className="mx-auto max-w-2xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          {t("title")}
        </h1>
        <p className="mx-auto max-w-xl text-lg text-muted-foreground text-balance">{t("subtitle")}</p>
        <PrivacyBadge />
      </section>
      <ToolSearch />
    </div>
  );
}

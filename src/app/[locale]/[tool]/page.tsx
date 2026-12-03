import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Faq, type FaqItem } from "@/components/tool-layout/faq";
import { HowItWorks } from "@/components/tool-layout/how-it-works";
import { PrivacyBadge } from "@/components/tool-layout/privacy-badge";
import { ToolRenderer } from "@/components/tool-layout/tool-renderer";
import { InfoPage } from "@/components/info-page/info-page";
import { routing, type Locale } from "@/i18n/routing";
import { PAGES, getPageBySlug, pagePath } from "@/lib/pages";
import { availableTools, getToolBySlug, toolPath } from "@/tools/registry";

type Params = Promise<{ locale: Locale; tool: string }>;

/**
 * Every available tool, and the info pages (privacy, about), pre-rendered in every
 * language; any other slug is a 404.
 */
export function generateStaticParams() {
  return routing.locales.flatMap((locale) =>
    [...availableTools, ...PAGES].map((entry) => ({ locale, tool: entry.slug[locale] })),
  );
}

function alternates(path: (locale: Locale) => string, locale: Locale) {
  return {
    canonical: path(locale),
    languages: {
      ...Object.fromEntries(routing.locales.map((l) => [l, path(l)])),
      "x-default": path(routing.defaultLocale),
    },
  };
}
export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, tool: slug } = await params;
  const page = getPageBySlug(locale, slug);
  if (page) {
    const t = await getTranslations({ locale, namespace: `pages.${page.id}` });
    return {
      title: t("metaTitle"),
      description: t("metaDescription"),
      alternates: alternates((l) => pagePath(page.id, l), locale),
      openGraph: { title: t("metaTitle"), description: t("metaDescription"), type: "website", locale, url: pagePath(page.id, locale) },
    };
  }
  const tool = getToolBySlug(locale, slug);
  if (!tool) return {};
  const t = await getTranslations({ locale, namespace: `tools.${tool.id}` });
  const title = t("metaTitle");
  const description = t("metaDescription");
  return {
    title,
    description,
    alternates: alternates((l) => toolPath(tool, l), locale),
    openGraph: { title, description, type: "website", locale, url: toolPath(tool, locale) },
  };
}

export default async function ToolPage({ params }: { params: Params }) {
  const { locale, tool: slug } = await params;
  setRequestLocale(locale);
  const page = getPageBySlug(locale, slug);
  if (page) return <InfoPage page={page} locale={locale} />;
  const tool = getToolBySlug(locale, slug);
  if (!tool) notFound();

  const t = await getTranslations({ locale, namespace: `tools.${tool.id}` });
  // Landing pages (e.g. "JPG to PNG") reuse the parent tool's steps and FAQ.
  const tContent = await getTranslations({ locale, namespace: `tools.${tool.contentFrom ?? tool.id}` });
  const tPage = await getTranslations({ locale, namespace: "toolPage" });
  const Icon = tool.icon;

  return (
    <div className="mx-auto max-w-5xl space-y-12">
      <header className="space-y-4">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-muted">
            <Icon className="size-5 text-primary-text" aria-hidden="true" />
          </span>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t("name")}</h1>
        </div>
        <p className="max-w-2xl text-lg text-muted-foreground">{t("intro")}</p>
        <PrivacyBadge usesServer={tool.usesServer} />
      </header>

      <ToolRenderer toolId={tool.id} />

      <HowItWorks title={tPage("howItWorks")} steps={tContent.raw("steps") as string[]} />
      <Faq title={tPage("faq")} items={tContent.raw("faq") as FaqItem[]} />
    </div>
  );
}

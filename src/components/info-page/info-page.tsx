import { getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/routing";
import type { InfoPage as InfoPageDef } from "@/lib/pages";

export interface InfoSection {
  title: string;
  paragraphs: string[];
}

/** Privacy and About: a title, an intro and sections of plain paragraphs, all from `pages.<id>`. */
export async function InfoPage({ page, locale }: { page: InfoPageDef; locale: Locale }) {
  const t = await getTranslations({ locale, namespace: `pages.${page.id}` });
  const sections = t.raw("sections") as InfoSection[];
  return (
    <article className="mx-auto max-w-2xl space-y-10">
      <header className="space-y-4">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t("title")}</h1>
        <p className="text-lg text-muted-foreground">{t("intro")}</p>
        <p className="text-sm text-muted-foreground">{t("updated")}</p>
      </header>
      {sections.map((section) => (
        <section key={section.title} className="space-y-3">
          <h2 className="text-xl font-semibold tracking-tight">{section.title}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph} className="leading-relaxed">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
    </article>
  );
}

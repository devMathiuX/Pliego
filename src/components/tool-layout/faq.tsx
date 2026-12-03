export interface FaqItem {
  q: string;
  a: string;
}

/** Frequently asked questions, plus FAQPage structured data for search engines. */
export function Faq({ title, items }: { title: string; items: FaqItem[] }) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };

  return (
    <section aria-labelledby="faq" className="space-y-4">
      <h2 id="faq" className="text-xl font-semibold tracking-tight">
        {title}
      </h2>
      <div className="divide-y rounded-xl border bg-surface">
        {items.map((item) => (
          <details key={item.q} className="group p-4">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-medium">
              {item.q}
              <span aria-hidden="true" className="text-muted-foreground transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="mt-2 text-sm text-muted-foreground">{item.a}</p>
          </details>
        ))}
      </div>
      <script
        type="application/ld+json"
        // JSON.stringify output is safe here: all strings come from our own translation files.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
    </section>
  );
}

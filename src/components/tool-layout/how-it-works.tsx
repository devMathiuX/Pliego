interface HowItWorksProps {
  title: string;
  steps: string[];
}

/** Three numbered steps under each tool. */
export function HowItWorks({ title, steps }: HowItWorksProps) {
  return (
    <section aria-labelledby="how-it-works" className="space-y-4">
      <h2 id="how-it-works" className="text-xl font-semibold tracking-tight">
        {title}
      </h2>
      <ol className="grid gap-3 sm:grid-cols-3">
        {steps.map((step, index) => (
          <li key={index} className="rounded-xl border bg-surface p-4">
            <span className="font-mono text-sm text-primary-text">0{index + 1}</span>
            <p className="mt-2 text-sm">{step}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Read-only view of a text result with a copy button. */
export function TextPreview({ blob, title }: { blob: Blob; title: string }) {
  const t = useTranslations("task");
  const id = useId();
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    void blob.text().then((value) => active && setText(value));
    return () => {
      active = false;
    };
  }, [blob]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the text can still be selected by hand.
    }
  }

  return (
    <section aria-labelledby={id} className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 id={id} className="truncate text-base font-semibold">
          {title}
        </h2>
        <Button variant="outline" size="sm" onClick={copy} disabled={!text}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied ? t("copied") : t("copyText")}
        </Button>
      </div>
      <textarea
        readOnly
        value={text}
        aria-labelledby={id}
        rows={12}
        className="w-full resize-y rounded-xl border bg-surface p-3 font-mono text-sm leading-relaxed"
      />
    </section>
  );
}

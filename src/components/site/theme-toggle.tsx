"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { useTranslations } from "next-intl";
import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

const ORDER = ["system", "light", "dark"] as const;
type Theme = (typeof ORDER)[number];

const noop = () => () => {};

/** Cycles between automatic (follows the OS), light and dark. */
export function ThemeToggle() {
  const t = useTranslations("header");
  const { theme, setTheme } = useTheme();
  // The stored theme is only known in the browser; render a neutral button on the server.
  const mounted = useSyncExternalStore(noop, () => true, () => false);

  const current: Theme = mounted && ORDER.includes(theme as Theme) ? (theme as Theme) : "system";
  const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length] ?? "system";
  const Icon = current === "light" ? Sun : current === "dark" ? Moon : Monitor;

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setTheme(next)}
      aria-label={t("theme", { current: t(`themes.${current}`), next: t(`themes.${next}`) })}
      title={t(`themes.${current}`)}
    >
      <Icon aria-hidden="true" />
    </Button>
  );
}

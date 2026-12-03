import { cn } from "@/lib/cn";

/** Pliego's mark: a sheet of paper with a folded corner, in the accent color. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7", className)} aria-hidden="true" focusable="false">
      <path d="M9 3h10l8 8v16a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" fill="var(--primary)" />
      <path d="M19 3v6a2 2 0 0 0 2 2h6Z" fill="var(--primary-hover)" />
      <path d="M12 17h10M12 21.5h7" stroke="var(--primary-foreground)" strokeOpacity=".55" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

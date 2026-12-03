const UNITS = ["B", "KB", "MB", "GB"] as const;

/**
 * Human-readable file size, using decimal units (1 KB = 1000 B) like macOS, iOS and Android.
 *
 * @example formatBytes(1_534_000, "es") // "1,5 MB"
 */
export function formatBytes(bytes: number, locale: string = "en"): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1000;
    unit += 1;
  }
  const maximumFractionDigits = unit === 0 || value >= 100 ? 0 : 1;
  const formatted = new Intl.NumberFormat(locale, { maximumFractionDigits }).format(value);
  return `${formatted} ${UNITS[unit]}`;
}

/**
 * Percentage saved going from `original` to `result` bytes.
 * Positive when the result is smaller, negative when it grew. Rounded to an integer.
 */
export function percentSaved(original: number, result: number): number {
  if (original <= 0) return 0;
  const value = Math.round(((original - result) / original) * 100);
  return Object.is(value, -0) ? 0 : value;
}

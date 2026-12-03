/**
 * Parses page ranges typed by people, 1-based: "1-3, 5, 8-" → [[0,1,2],[4],[7,…,last]].
 * Returns null if any part is invalid or out of range.
 */
export function parsePageRanges(input: string, pageCount: number): number[][] | null {
  const parts = input
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  const ranges: number[][] = [];
  for (const part of parts) {
    const match = /^(\d*)\s*[-–]\s*(\d*)$/.exec(part) ?? /^(\d+)$/.exec(part);
    if (!match) return null;
    const isRange = part.includes("-") || part.includes("–");
    const start = match[1] ? Number(match[1]) : 1;
    const end = isRange ? (match[2] ? Number(match[2]) : pageCount) : start;
    if (start < 1 || end > pageCount || start > end) return null;
    ranges.push(Array.from({ length: end - start + 1 }, (_, index) => start - 1 + index));
  }
  return ranges;
}

/** Compact label for a list of 0-based pages: [0,1,2,4] → "1-3, 5". */
export function formatPageList(pages: number[]): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const parts: string[] = [];
  let start = sorted[0];
  let previous = start;
  for (const page of [...sorted.slice(1), undefined]) {
    if (start === undefined || previous === undefined) break;
    if (page !== undefined && page === previous + 1) {
      previous = page;
      continue;
    }
    parts.push(start === previous ? `${start + 1}` : `${start + 1}-${previous + 1}`);
    start = page;
    previous = page;
  }
  return parts.join(", ");
}

/** Normalizes any angle to 0, 90, 180 or 270. */
export function normalizeRotation(angle: number): 0 | 90 | 180 | 270 {
  return ((((Math.round(angle / 90) * 90) % 360) + 360) % 360) as 0 | 90 | 180 | 270;
}

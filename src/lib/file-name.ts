/** Returns the extension of a file name in lower case, without the dot ("" if none). */
export function getExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return "";
  return name.slice(dot + 1).toLowerCase();
}

/** Replaces (or adds) the extension of a file name. */
export function replaceExtension(name: string, extension: string): string {
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  return `${base}.${extension}`;
}

/**
 * Makes every name in the list unique, the way a file manager would:
 * "photo.jpg", "photo.jpg" → "photo.jpg", "photo (1).jpg".
 * Comparison is case-insensitive because some file systems are.
 */
export function dedupeFileNames(names: readonly string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    let candidate = name;
    let counter = 1;
    while (used.has(candidate.toLowerCase())) {
      const dot = name.lastIndexOf(".");
      candidate =
        dot > 0
          ? `${name.slice(0, dot)} (${counter})${name.slice(dot)}`
          : `${name} (${counter})`;
      counter += 1;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

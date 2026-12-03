import { getExtension } from "./file-name";

/**
 * Checks a file against an `accept` attribute value ("image/png,.jpg,video/*").
 * Mirrors what the browser's file picker does, so drag-and-drop and paste
 * follow the same rules as the "Choose files" button.
 */
export function matchesAccept(file: { name: string; type: string }, accept: string): boolean {
  const rules = accept
    .split(",")
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean);
  if (rules.length === 0) return true;

  const type = file.type.toLowerCase();
  const extension = getExtension(file.name);

  return rules.some((rule) => {
    if (rule.startsWith(".")) return rule.slice(1) === extension;
    if (rule.endsWith("/*")) return type.startsWith(rule.slice(0, -1));
    return rule === type;
  });
}

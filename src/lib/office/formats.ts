/** Office formats LibreOffice (inside Gotenberg) converts to PDF. Shared by the API route and the tool. */
export const OFFICE_EXTENSIONS = ["doc", "docx", "odt", "rtf", "xls", "xlsx", "ods", "ppt", "pptx", "odp"] as const;

export const OFFICE_ACCEPT = OFFICE_EXTENSIONS.map((extension) => `.${extension}`).join(",");

/** 20 MB, as the spec asks. Hosting platforms may cap request bodies lower (see README). */
export const OFFICE_MAX_BYTES = 20_000_000;

export function officeExtension(name: string): string | null {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  return (OFFICE_EXTENSIONS as readonly string[]).includes(extension) ? extension : null;
}

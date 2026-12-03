/** Triggers a browser download of `blob` with the given file name. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Give the browser time to start the download before freeing the memory.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Whether the Web Share API can share these files (mostly mobile browsers). */
export function canShareFiles(files: File[]): boolean {
  if (typeof navigator === "undefined" || typeof navigator.canShare !== "function") return false;
  try {
    return files.length > 0 && navigator.canShare({ files });
  } catch {
    return false;
  }
}

/**
 * Opens the native share sheet. Resolves to false if the user closed it
 * or sharing failed, so callers can fall back to a download.
 */
export async function shareFiles(files: File[], title: string): Promise<boolean> {
  try {
    await navigator.share({ files, title });
    return true;
  } catch {
    return false;
  }
}

import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Page, Request } from "@playwright/test";

const here = path.dirname(fileURLToPath(import.meta.url));
export const fixture = (name: string) => path.join(here, "fixtures", name);

/** Opens a tool page and waits until its (lazily loaded) UI is hydrated. */
export async function openTool(page: Page, url: string) {
  await page.goto(url);
  await page.waitForLoadState("networkidle");
}

/** Records every request that carries a body. Files must never leave the device. */
export function watchUploads(page: Page): Request[] {
  const uploads: Request[] = [];
  page.on("request", (request) => {
    if (request.postDataBuffer()) uploads.push(request);
  });
  return uploads;
}

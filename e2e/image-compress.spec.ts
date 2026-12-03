import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page, type Request } from "@playwright/test";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) => path.join(here, "fixtures", name);

/** Waits until the tool UI is hydrated (its code is loaded lazily). */
async function openTool(page: Page, url: string) {
  await page.goto(url);
  await page.waitForLoadState("networkidle");
}

test.describe("compress image", () => {
  test("compresses locally, compares and downloads", async ({ page }) => {
    // Record every request that carries a body: none should (files never leave the device).
    const uploads: Request[] = [];
    page.on("request", (request) => {
      if (request.postDataBuffer()) uploads.push(request);
    });

    await openTool(page, "/es/comprimir-imagen");
    await page.getByRole("radio", { name: "WebP" }).click();
    await page.locator('input[type="file"]').setInputFiles([fixture("photo.jpg"), fixture("graphic.png")]);

    const queue = page.getByRole("region", { name: "Archivos" });
    await expect(queue.getByText("Listo", { exact: true })).toHaveCount(2, { timeout: 60_000 });
    await expect(queue.getByText(/−\d+%/).first()).toBeVisible();

    // Before/after comparator with keyboard control.
    const slider = page.getByRole("slider", { name: "Comparar original y comprimida" });
    await expect(slider).toHaveValue("50");
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    await expect(slider).toHaveValue("51");

    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: /Descargar todo \(2\) en ZIP/ }).click();
    expect((await download).suggestedFilename()).toBe("pliego.zip");

    expect(uploads.map((r) => `${r.method()} ${r.url()}`)).toEqual([]);
  });

  test("rejects unsupported files with a human message", async ({ page }) => {
    await openTool(page, "/en/compress-image");
    await page.locator('input[type="file"]').setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("hello"),
    });
    await expect(page.getByText("This format isn't supported by this tool.")).toBeVisible();
  });

  test("remembers the last options", async ({ page }) => {
    await openTool(page, "/en/compress-image");
    await page.getByRole("radio", { name: "AVIF" }).click();
    await page.reload();
    await expect(page.getByRole("radio", { name: "AVIF" })).toHaveAttribute("aria-checked", "true");
  });
});

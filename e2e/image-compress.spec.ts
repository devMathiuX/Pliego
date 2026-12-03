import { expect, test } from "@playwright/test";
import { fixture, openTool, watchUploads } from "./helpers";

test.describe("compress image", () => {
  test("compresses locally, compares and downloads", async ({ page }) => {
    const uploads = watchUploads(page);

    await openTool(page, "/es/comprimir-imagen");
    await page.getByRole("radio", { name: "WebP" }).click();
    await page.locator('input[type="file"]').setInputFiles([fixture("photo.jpg"), fixture("graphic.png")]);

    const queue = page.getByRole("region", { name: "Archivos" });
    await expect(queue.getByText("Listo", { exact: true })).toHaveCount(2, { timeout: 60_000 });
    await expect(queue.getByText(/−\d+%/).first()).toBeVisible();

    // Before/after comparator with keyboard control.
    const slider = page.getByRole("slider", { name: "Comparar original y resultado" });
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

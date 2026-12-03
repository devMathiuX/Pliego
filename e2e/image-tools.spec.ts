import { expect, test } from "@playwright/test";
import { fixture, openTool, watchUploads } from "./helpers";

test.describe("image tools", () => {
  test("converts JPG to PNG on its landing page", async ({ page }) => {
    const uploads = watchUploads(page);
    await openTool(page, "/en/jpg-to-png");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("JPG to PNG");
    await page.locator('input[type="file"]').setInputFiles(fixture("photo.jpg"));
    const queue = page.getByRole("region", { name: "Files" });
    await expect(queue.getByText("Ready", { exact: true })).toBeVisible({ timeout: 60_000 });
    const download = page.waitForEvent("download");
    await queue.getByRole("button", { name: /Download photo\.jpg/ }).click();
    expect((await download).suggestedFilename()).toBe("photo.png");
    expect(uploads).toEqual([]);
  });

  test("builds a multi-size favicon from an SVG", async ({ page }) => {
    await openTool(page, "/es/generar-favicon");
    await page.locator('input[type="file"]').setInputFiles({
      name: "logo.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="#10b981"/></svg>'),
    });
    const queue = page.getByRole("region", { name: "Archivos" });
    await expect(queue.getByText("Listo", { exact: true })).toBeVisible({ timeout: 60_000 });
    const download = page.waitForEvent("download");
    await queue.getByRole("button", { name: /Descargar logo\.svg/ }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("logo.ico");
  });

  test("resizes by pixels keeping the aspect ratio", async ({ page }) => {
    await openTool(page, "/en/resize-image");
    await page.getByRole("radio", { name: "Pixels" }).click();
    await page.getByLabel("Width").fill("400");
    await page.getByLabel("Height").fill("");
    await page.locator('input[type="file"]').setInputFiles(fixture("photo.jpg"));
    await expect(page.getByText("400×267")).toBeVisible({ timeout: 60_000 });
  });

  test("crops to a square after previewing", async ({ page }) => {
    await openTool(page, "/en/crop-image");
    await page.getByRole("radio", { name: "1:1" }).click();
    await page.locator('input[type="file"]').setInputFiles(fixture("photo.jpg"));
    const area = page.getByRole("slider", { name: "Crop area" });
    await expect(area).toBeVisible();
    await area.focus();
    await page.keyboard.press("ArrowRight");
    await page.getByRole("button", { name: "Process 1 image" }).click();
    await expect(page.getByText("1066×1066")).toBeVisible({ timeout: 60_000 });
  });

  test("stamps a text watermark", async ({ page }) => {
    await openTool(page, "/en/watermark-image");
    await page.getByLabel("Text", { exact: true }).fill("© Pliego");
    await page.locator('input[type="file"]').setInputFiles(fixture("graphic.png"));
    await page.getByRole("button", { name: "Process 1 image" }).click();
    await expect(page.getByRole("slider", { name: "Compare original and result" })).toBeVisible({ timeout: 60_000 });
  });
});

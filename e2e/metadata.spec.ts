import { expect, test } from "@playwright/test";
import { fixture, openTool, watchUploads } from "./helpers";

test.describe("metadata", () => {
  test("shows camera, author and a GPS warning", async ({ page }) => {
    const uploads = watchUploads(page);
    await openTool(page, "/en/view-metadata");
    await page.locator('input[type="file"]').setInputFiles(fixture("gps.jpg"));
    await expect(page.getByText("This photo includes the location where it was taken.")).toBeVisible();
    await expect(page.getByText("34.60361° S, 58.38167° W")).toBeVisible();
    await expect(page.getByText("PliegoCam")).toBeVisible();
    await expect(page.getByText("Ana Perez")).toBeVisible();
    expect(uploads).toEqual([]);
  });

  test("removes metadata in batch", async ({ page }) => {
    await openTool(page, "/es/borrar-metadatos");
    await page.locator('input[type="file"]').setInputFiles([fixture("gps.jpg"), fixture("text.png")]);
    const queue = page.getByRole("region", { name: "Archivos" });
    await expect(queue.getByText("metadatos borrados")).toHaveCount(2, { timeout: 30_000 });
  });

  test("edits the author of a JPG", async ({ page }) => {
    await openTool(page, "/en/edit-metadata");
    await page.locator('input[type="file"]').setInputFiles(fixture("gps.jpg"));
    const author = page.getByLabel("Author");
    await expect(author).toHaveValue("Ana Perez");
    await author.fill("Bea");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save and download" }).click();
    expect((await download).suggestedFilename()).toBe("gps.jpg");
  });

  test("flags images that declare AI in their metadata", async ({ page }) => {
    const uploads = watchUploads(page);
    await openTool(page, "/en/ai-image-checker");
    await expect(page.getByText(/can't detect invisible watermarks like SynthID/)).toBeVisible();
    await page.locator('input[type="file"]').setInputFiles(fixture("gps.jpg"));
    await expect(page.getByText("Declares it's AI")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("AI-generated", { exact: true })).toBeVisible();
    // The C2PA SDK loaded and read the file (no manifest here), instead of failing.
    await expect(page.getByText(/couldn.t read Content Credentials/)).toHaveCount(0);
    await page.locator('input[type="file"]').setInputFiles(fixture("photo.jpg"));
    await expect(page.getByText("No origin information")).toBeVisible({ timeout: 60_000 });
    expect(uploads).toEqual([]);
  });

  test("reads and validates Content Credentials (C2PA)", async ({ page }) => {
    await openTool(page, "/en/ai-image-checker");
    // Sample from the c2pa-rs test suite, signed with a test certificate (not on the trust list).
    await page.locator('input[type="file"]').setInputFiles(fixture("c2pa-C.jpg"));
    await expect(page.getByText("Has credentials with no AI mark")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("Valid, unverified signer")).toBeVisible();
    await expect(page.getByText("C2PA Signer")).toBeVisible();
    await expect(page.getByText("Created", { exact: true })).toBeVisible();
  });
});

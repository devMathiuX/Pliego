import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { fixture, openTool } from "./helpers";

const PAGES = ["/es", "/en/compress-image", "/es/unir-pdf", "/en/organize-pdf", "/es/convertir-datos", "/en/video-to-gif", "/es/office-a-pdf", "/es/privacidad", "/en/about"];

const scan = (page: import("@playwright/test").Page) =>
  new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();

test.describe("accessibility (axe, WCAG 2.2 AA)", () => {
  for (const path of PAGES) {
    test(`no violations on ${path}`, async ({ page }) => {
      await openTool(page, path);
      const { violations } = await scan(page);
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    });
  }

  test("no violations in dark mode", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await openTool(page, "/es");
    const { violations } = await scan(page);
    expect(violations.map((v) => v.id)).toEqual([]);
  });

  test("no violations with a processed file", async ({ page }) => {
    await openTool(page, "/en/compress-image");
    await page.locator('input[type="file"]').setInputFiles(fixture("photo.jpg"));
    await expect(page.getByRole("region", { name: "Files" }).getByText("Ready", { exact: true })).toBeVisible({ timeout: 60_000 });
    const { violations } = await scan(page);
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
});

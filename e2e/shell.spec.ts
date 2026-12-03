import { expect, test } from "@playwright/test";

test.describe("site shell", () => {
  test("redirects to the browser's language", async ({ browser }) => {
    const en = await browser.newContext({ locale: "en-US" });
    const page = await en.newPage();
    await page.goto("/");
    await expect(page).toHaveURL(/\/en$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await en.close();

    const es = await browser.newContext({ locale: "es-AR" });
    const pageEs = await es.newPage();
    await pageEs.goto("/");
    await expect(pageEs).toHaveURL(/\/es$/);
    await es.close();
  });

  test("home lists tools and search filters them", async ({ page }) => {
    await page.goto("/es");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // Featured section plus its own category.
    await expect(page.getByRole("link", { name: /Comprimir imagen/ })).toHaveCount(2);
    await page.keyboard.press("/");
    await expect(page.getByRole("searchbox")).toBeFocused();
    await page.getByRole("searchbox").fill("compresion");
    await expect(page.getByRole("link", { name: /Comprimir imagen/ })).toBeVisible();
    await expect(page.getByText("Unir PDF")).toHaveCount(0);
  });

  test("category pills filter the grid", async ({ page }) => {
    await page.goto("/es");
    const filters = page.getByRole("group", { name: "Filtrar por categoría" });
    await filters.getByRole("button", { name: "PDF" }).click();
    await expect(filters.getByRole("button", { name: "PDF" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("link", { name: /Unir PDF/ })).toHaveCount(1);
    await expect(page.getByRole("heading", { name: "Destacadas" })).toHaveCount(0);
    await expect(page.getByText("Comprimir imagen")).toHaveCount(0);
    await filters.getByRole("button", { name: "Todas" }).click();
    await expect(page.getByRole("heading", { name: "Destacadas" })).toBeVisible();
  });

  test("language switch keeps the translated tool URL", async ({ page }) => {
    await page.goto("/es/comprimir-imagen");
    await page.getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL(/\/en\/compress-image$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Compress image");
  });

  test("theme toggle switches to dark mode", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/en");
    const toggle = page.getByRole("button", { name: /Theme:/ });
    await toggle.click(); // system → light
    await toggle.click(); // light → dark
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("unknown tools are a 404", async ({ page }) => {
    const response = await page.goto("/es/no-existe");
    expect(response?.status()).toBe(404);
  });
});

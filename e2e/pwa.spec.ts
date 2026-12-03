import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "allow" });

test.describe("PWA", () => {
  test.skip(({ isMobile }) => isMobile, "one run is enough");

  test("has a manifest with installable icons", async ({ page, request }) => {
    await page.goto("/es");
    const href = await page.locator('link[rel="manifest"]').getAttribute("href");
    expect(href).toBeTruthy();
    const manifest = await (await request.get(href!)).json();
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true);
  });

  test("works offline after a visit", async ({ page, context }) => {
    await page.goto("/en/compress-image");
    await page.evaluate(() => navigator.serviceWorker.ready);
    // Load once more under the active worker so the page and its chunks are cached.
    await page.reload();
    await page.waitForLoadState("networkidle");
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Compress image" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Choose files/ })).toBeVisible();
    await context.setOffline(false);
  });
});

test.describe("SEO", () => {
  test.skip(({ isMobile }) => isMobile, "one run is enough");

  test("tool pages have hreflang, canonical, Open Graph and FAQ data", async ({ page, request }) => {
    await page.goto("/es/comprimir-imagen");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/es\/comprimir-imagen$/);
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute("href", /\/en\/compress-image$/);
    await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveCount(1);
    const image = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(image).toContain("opengraph-image");
    const response = await request.get(new URL(image!).pathname + new URL(image!).search);
    expect(response.headers()["content-type"]).toBe("image/png");
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
    expect(ld["@type"]).toBe("FAQPage");
  });

  test("sitemap lists tools and info pages in both languages", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    for (const path of ["/es/comprimir-video", "/en/office-to-pdf", "/es/privacidad", "/en/about"]) expect(xml).toContain(path);
    expect(xml).toContain('hreflang="en"');
  });

  test("the language switch keeps the page", async ({ page }) => {
    await page.goto("/es/privacidad");
    await page.getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL(/\/en\/privacy$/);
    await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
  });
});

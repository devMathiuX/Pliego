import { expect, test } from "@playwright/test";
import { openTool } from "./helpers";

test.describe("extras", () => {
  test("generates a WiFi QR code and downloads PNG and SVG", async ({ page }) => {
    await openTool(page, "/en/qr-generator");
    await page.getByRole("radio", { name: "WiFi" }).click();
    await page.getByLabel("Network name (SSID)").fill("Casa");
    await page.getByLabel("Password").fill("secreta");
    await expect(page.getByRole("img", { name: "Generated QR code" })).toBeVisible();

    const png = page.waitForEvent("download");
    await page.getByRole("button", { name: "PNG" }).click();
    expect((await png).suggestedFilename()).toBe("qr.png");

    const svg = page.waitForEvent("download");
    await page.getByRole("button", { name: "SVG" }).click();
    expect((await svg).suggestedFilename()).toBe("qr.svg");
  });

  test("warns about low contrast", async ({ page }) => {
    await openTool(page, "/en/qr-generator");
    await page.getByLabel("Web address").fill("pliego.app");
    await page.locator('input[type="color"]').first().fill("#eeeeee");
    await expect(page.getByText(/Low contrast/)).toBeVisible();
  });
});

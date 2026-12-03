import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { unzipSync } from "fflate";
import { fixture, openTool, watchUploads } from "./helpers";

test.describe("data and ZIP tools", () => {
  test("converts CSV to JSON with a preview", async ({ page }) => {
    const uploads = watchUploads(page);
    await openTool(page, "/es/csv-a-json");
    await page.locator('input[type="file"]').setInputFiles(fixture("people.csv"));
    await expect(page.getByText("3 filas · 3 columnas · leído como CSV")).toBeVisible();
    await expect(page.getByRole("cell", { name: "Pérez, Juan" })).toBeVisible();
    await page.getByRole("button", { name: "Convertir a JSON" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("region", { name: "Resultado" }).getByRole("button", { name: "Descargar people.json" }).click();
    const json = JSON.parse(await readFile(await (await download).path(), "utf8"));
    expect(json).toEqual([
      { nombre: "Ana", edad: 31, ciudad: "Córdoba" },
      { nombre: "Pérez, Juan", edad: 45, ciudad: "Rosario" },
      { nombre: "Lucía", edad: 28, ciudad: null },
    ]);
    expect(uploads).toEqual([]);
  });

  test("converts CSV to Excel", async ({ page }) => {
    await openTool(page, "/en/convert-data");
    await page.locator('input[type="file"]').setInputFiles(fixture("people.csv"));
    await page.getByRole("radio", { name: "Excel" }).last().click();
    await page.getByRole("button", { name: "Convert to Excel" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("region", { name: "Result" }).getByRole("button", { name: "Download people.xlsx" }).click();
    const bytes = await readFile(await (await download).path());
    expect(Object.keys(unzipSync(new Uint8Array(bytes)))).toContain("xl/worksheets/sheet1.xml");
  });

  test("creates and extracts a ZIP", async ({ page }) => {
    await openTool(page, "/en/create-zip");
    await page.locator('input[type="file"]').first().setInputFiles([fixture("people.csv"), fixture("doc.pdf")]);
    await expect(page.getByText("2 files", { exact: false }).first()).toBeVisible();
    await page.getByLabel("ZIP name").fill("my files");
    await page.getByRole("button", { name: "Create ZIP" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("region", { name: "Result" }).getByRole("button", { name: "Download my files.zip" }).click();
    const zipPath = await (await download).path();
    const zip = unzipSync(new Uint8Array(await readFile(zipPath)));
    expect(Object.keys(zip).sort()).toEqual(["doc.pdf", "people.csv"]);

    await openTool(page, "/en/extract-zip");
    await page.locator('input[type="file"]').setInputFiles({ name: "my files.zip", mimeType: "application/zip", buffer: await readFile(zipPath) });
    const contents = page.getByRole("region", { name: "Contents" });
    await expect(contents.getByText("people.csv")).toBeVisible();
    const extracted = page.waitForEvent("download");
    await contents.getByRole("button", { name: "Download people.csv" }).click();
    expect(await readFile(await (await extracted).path(), "utf8")).toContain("Pérez, Juan");
  });
});

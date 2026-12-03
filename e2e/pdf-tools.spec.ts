import { readFile } from "node:fs/promises";
import { PDFDocument } from "@cantoo/pdf-lib";
import { expect, test, type Download, type Page } from "@playwright/test";
import { unzipSync } from "fflate";
import { fixture, openTool, watchUploads } from "./helpers";

async function bytesOf(download: Download): Promise<Uint8Array> {
  const path = await download.path();
  return new Uint8Array(await readFile(path));
}

async function pdfOf(download: Download, password?: string) {
  return PDFDocument.load(await bytesOf(download), password ? { password } : undefined);
}

/** Clicks the single-result download button and returns the download. */
async function downloadResult(page: Page, name: RegExp | string) {
  const download = page.waitForEvent("download");
  await page.getByRole("region", { name: /Result|Resultado/ }).getByRole("button", { name: typeof name === "string" ? `Download ${name}` : name }).click();
  return download;
}

async function downloadFromQueue(page: Page, fileName: string, lang: "en" | "es" = "en") {
  const queue = page.getByRole("region", { name: lang === "en" ? "Files" : "Archivos" });
  await expect(queue.getByText(lang === "en" ? "Ready" : "Listo", { exact: true })).toBeVisible({ timeout: 90_000 });
  const download = page.waitForEvent("download");
  await queue.getByRole("button", { name: `${lang === "en" ? "Download" : "Descargar"} ${fileName}` }).click();
  return download;
}

test.describe("PDF tools", () => {
  test("merges PDFs in the chosen order", async ({ page }) => {
    const uploads = watchUploads(page);
    await openTool(page, "/en/merge-pdf");
    await page.locator('input[type="file"]').setInputFiles([fixture("doc.pdf"), fixture("scan.pdf")]);
    const list = page.getByRole("list", { name: "PDFs in the order they will be merged" });
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await page.getByRole("button", { name: "Move scan.pdf up" }).click();
    await expect(list.getByRole("listitem").first()).toContainText("scan.pdf");
    await page.getByRole("button", { name: "Merge 2 PDFs" }).click();
    const merged = await pdfOf(await downloadResult(page, "merged.pdf"));
    expect(merged.getPageCount()).toBe(4);
    // scan.pdf (one 288 pt wide image page) now comes first, then the A4 pages.
    expect(merged.getPages().map((p) => Math.round(p.getWidth()))).toEqual([288, 595, 842, 595]);
    expect(uploads).toEqual([]);
  });

  test("splits by ranges", async ({ page }) => {
    await openTool(page, "/es/dividir-pdf");
    await page.locator('input[type="file"]').setInputFiles(fixture("doc.pdf"));
    await expect(page.getByText("3 páginas")).toBeVisible();
    await page.getByLabel("Rangos de páginas").fill("1, 2-9");
    await expect(page.getByText(/Revisá los rangos/)).toBeVisible();
    await page.getByLabel("Rangos de páginas").fill("1, 2-3");
    await page.getByRole("button", { name: "Crear 2 PDF" }).click();
    const results = page.getByRole("region", { name: "Resultado" });
    // The first run also starts the PDF worker, which is slow on CI machines.
    await expect(results.getByText("doc-paginas-1.pdf")).toBeVisible({ timeout: 30_000 });
    await expect(results.getByText("doc-paginas-2-3.pdf")).toBeVisible();
    const download = page.waitForEvent("download");
    await results.getByRole("button", { name: "Descargar doc-paginas-2-3.pdf" }).click();
    expect((await pdfOf(await download)).getPageCount()).toBe(2);
  });

  test("reorders and deletes pages with thumbnails", async ({ page }) => {
    await openTool(page, "/en/organize-pdf");
    await page.locator('input[type="file"]').setInputFiles(fixture("doc.pdf"));
    await expect(page.getByRole("img", { name: "Page 3" })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Delete page 2" }).click();
    // Keyboard reordering: lift page 3, move it left, drop it.
    const handle = page.getByRole("button", { name: "Move page 3" });
    await handle.focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Space");
    await page.getByRole("button", { name: "Rotate page 1 right" }).click();
    await page.getByRole("button", { name: "Save PDF" }).click();
    const out = await pdfOf(await downloadResult(page, "doc-organized.pdf"));
    expect(out.getPageCount()).toBe(2);
    // Page 3 was landscape in the source? No: pages 1 and 3 are portrait, so check rotation instead.
    const rotations = out.getPages().map((p) => p.getRotation().angle);
    expect(rotations).toContain(90);
  });

  test("rotates every page", async ({ page }) => {
    await openTool(page, "/es/rotar-pdf");
    await page.locator('input[type="file"]').setInputFiles(fixture("doc.pdf"));
    await expect(page.getByRole("img", { name: "Página 1" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Borrar la página 1" })).toHaveCount(0);
    await page.getByRole("button", { name: "Todas a la derecha" }).click();
    await page.getByRole("button", { name: "Guardar PDF" }).click();
    const out = await pdfOf(await downloadResult(page, /Descargar doc-rotado\.pdf/));
    expect(out.getPages().map((p) => p.getRotation().angle)).toEqual([90, 90, 90]);
  });

  test("adds and removes a password", async ({ page }) => {
    await openTool(page, "/en/protect-pdf");
    await page.locator('input[type="file"]').setInputFiles(fixture("doc.pdf"));
    await expect(page.getByRole("button", { name: "Type the password twice" })).toBeDisabled();
    await page.getByLabel("Password", { exact: true }).fill("s3creto");
    await page.getByLabel("Repeat the password").fill("s3creto");
    await page.getByRole("button", { name: "Protect 1 PDF" }).click();
    const locked = await bytesOf(await downloadFromQueue(page, "doc.pdf"));
    await expect(PDFDocument.load(locked)).rejects.toThrow();
    expect((await PDFDocument.load(locked, { password: "s3creto" })).getPageCount()).toBe(3);

    await openTool(page, "/en/unlock-pdf");
    await page.getByLabel("Current password").fill("wrong");
    await page.locator('input[type="file"]').setInputFiles(fixture("locked.pdf"));
    await page.getByRole("button", { name: "Unlock 1 PDF" }).click();
    await expect(page.getByText("The password is incorrect.")).toBeVisible();
    await page.getByLabel("Current password").fill("abc");
    await page.getByRole("button", { name: "Retry locked.pdf" }).click();
    const unlocked = await PDFDocument.load(await bytesOf(await downloadFromQueue(page, "locked.pdf")));
    expect(unlocked.isEncrypted).toBe(false);
  });

  test("tells people to unlock a protected PDF first", async ({ page }) => {
    await openTool(page, "/en/split-pdf");
    await page.locator('input[type="file"]').setInputFiles(fixture("locked.pdf"));
    await expect(page.getByText(/needs a password to open/)).toBeVisible();
  });

  test("adds a text watermark", async ({ page }) => {
    await openTool(page, "/en/watermark-pdf");
    await page.getByLabel("Text", { exact: true }).fill("DRAFT");
    await page.locator('input[type="file"]').setInputFiles(fixture("doc.pdf"));
    await page.getByRole("button", { name: "Watermark 1 PDF" }).click();
    const out = await bytesOf(await downloadFromQueue(page, "doc.pdf"));
    expect(out.length).toBeGreaterThan(2000);
  });

  test("compresses with Ghostscript", async ({ page }) => {
    test.setTimeout(180_000);
    const uploads = watchUploads(page);
    await openTool(page, "/en/compress-pdf");
    await page.getByRole("radio", { name: "Strong" }).click();
    await page.locator('input[type="file"]').setInputFiles(fixture("scan.pdf"));
    const out = await bytesOf(await downloadFromQueue(page, "scan.pdf"));
    expect(out.length).toBeLessThan(214_058);
    expect((await PDFDocument.load(out)).getPageCount()).toBe(1);
    expect(uploads).toEqual([]);
  });

  test("turns pages into images", async ({ page }) => {
    await openTool(page, "/en/pdf-to-images");
    await page.getByRole("radio", { name: "72 dpi" }).click();
    await page.locator('input[type="file"]').setInputFiles(fixture("doc.pdf"));
    await expect(page.getByText("3 images in a ZIP")).toBeVisible({ timeout: 60_000 });
    const zip = unzipSync(await bytesOf(await downloadFromQueue(page, "doc.pdf")));
    expect(Object.keys(zip).sort()).toEqual(["doc-1.jpg", "doc-2.jpg", "doc-3.jpg"]);
  });

  test("extracts text and suggests OCR for scans", async ({ page }) => {
    await openTool(page, "/es/pdf-a-texto");
    await page.locator('input[type="file"]').setInputFiles([fixture("doc.pdf"), fixture("scan.pdf")]);
    await expect(page.getByText(/No tiene texto seleccionable/)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("link", { name: "Probá con OCR." })).toHaveAttribute("href", "/es/ocr");
    await page.getByRole("button", { name: "doc.pdf", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "doc.txt" })).toHaveValue(/Hola mundo\. Texto para extraer con Pliego\./);
  });

  test("recognizes text with OCR", async ({ page }) => {
    test.setTimeout(240_000);
    const uploads = watchUploads(page);
    await openTool(page, "/en/ocr");
    await page.locator('input[type="file"]').setInputFiles(fixture("ocr.png"));
    await expect(page.getByRole("region", { name: "Files" }).getByText("Ready", { exact: true })).toBeVisible({ timeout: 200_000 });
    const text = page.getByRole("textbox", { name: "ocr.txt" });
    await expect(text).toHaveValue(/Pliego reconoce texto/);
    await expect(text).toHaveValue(/Hello from the browser 2026/);
    expect(uploads).toEqual([]);
  });

  test("builds a PDF from images", async ({ page }) => {
    await openTool(page, "/es/imagenes-a-pdf");
    await page.locator('input[type="file"]').setInputFiles([fixture("photo.jpg"), fixture("graphic.png")]);
    await page.getByRole("button", { name: "Crear PDF con 2 imágenes" }).click();
    const out = await pdfOf(await downloadResult(page, /Descargar imagenes\.pdf/));
    expect(out.getPageCount()).toBe(2);
  });
});

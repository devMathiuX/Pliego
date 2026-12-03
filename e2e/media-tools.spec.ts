import { readFile } from "node:fs/promises";
import { expect, test, type Download, type Page } from "@playwright/test";
import { fixture, openTool, watchUploads } from "./helpers";

async function bytesOf(download: Download): Promise<Uint8Array> {
  return new Uint8Array(await readFile(await download.path()));
}

async function downloadFromQueue(page: Page, fileName: string) {
  const queue = page.getByRole("region", { name: "Files" });
  // The first job downloads and starts ffmpeg (~30 MB of WebAssembly).
  await expect(queue.getByText("Ready", { exact: true })).toBeVisible({ timeout: 120_000 });
  const download = page.waitForEvent("download");
  await queue.getByRole("button", { name: `Download ${fileName}` }).click();
  return download;
}

const ascii = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));

// ffmpeg is heavy: run these once, on the desktop project, with a generous timeout.
test.describe("audio and video tools", () => {
  test.skip(({ isMobile }) => isMobile, "ffmpeg tests run on desktop only");
  test.setTimeout(180_000);

  test("isolates only the ffmpeg pages", async ({ page }) => {
    await openTool(page, "/en/convert-video");
    expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
    await openTool(page, "/en/compress-image");
    expect(await page.evaluate(() => crossOriginIsolated)).toBe(false);
  });

  test("converts a video to WebM", async ({ page }) => {
    const uploads = watchUploads(page);
    await openTool(page, "/en/convert-video");
    await page.getByRole("radio", { name: "WEBM" }).check();
    await page.locator('input[type="file"]').setInputFiles(fixture("clip.mp4"));
    const download = await downloadFromQueue(page, "clip.mp4");
    expect(download.suggestedFilename()).toBe("clip.webm");
    const bytes = await bytesOf(download);
    // EBML header of a Matroska/WebM file.
    expect([...bytes.slice(0, 4)]).toEqual([0x1a, 0x45, 0xdf, 0xa3]);
    expect(uploads).toEqual([]);
  });

  test("converts audio to MP3", async ({ page }) => {
    await openTool(page, "/es/convertir-audio");
    await page.getByRole("radio", { name: "MP3" }).check();
    await page.locator('input[type="file"]').setInputFiles(fixture("tone.wav"));
    const queue = page.getByRole("region", { name: "Archivos" });
    await expect(queue.getByText("Listo", { exact: true })).toBeVisible({ timeout: 120_000 });
    const download = page.waitForEvent("download");
    await queue.getByRole("button", { name: "Descargar tone.wav" }).click();
    expect((await download).suggestedFilename()).toBe("tone.mp3");
    const bytes = await bytesOf(await download);
    expect(ascii(bytes, 0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0)).toBe(true);
  });

  test("extracts the audio track", async ({ page }) => {
    await openTool(page, "/en/extract-audio");
    // M4A copies the AAC track as is.
    await page.getByRole("radio", { name: "M4A" }).check();
    await page.locator('input[type="file"]').setInputFiles(fixture("clip.mp4"));
    const download = await downloadFromQueue(page, "clip.mp4");
    expect(download.suggestedFilename()).toBe("clip.m4a");
    expect(ascii(await bytesOf(download), 4, 8)).toBe("ftyp");
  });

  test("compresses a video", async ({ page }) => {
    await openTool(page, "/en/compress-video");
    await page.getByRole("radio", { name: "Smallest" }).check();
    await page.locator('input[type="file"]').setInputFiles(fixture("clip.mp4"));
    const download = await downloadFromQueue(page, "clip.mp4");
    expect(download.suggestedFilename()).toMatch(/^clip(-compressed)?\.mp4$/);
    expect(ascii(await bytesOf(download), 4, 8)).toBe("ftyp");
  });

  test("turns a video into a GIF", async ({ page }) => {
    await openTool(page, "/en/video-to-gif");
    await page.locator('input[type="file"]').setInputFiles(fixture("clip.mp4"));
    await expect(page.getByRole("button", { name: "Create GIF" })).toBeEnabled();
    await page.getByRole("button", { name: "Create GIF" }).click();
    const result = page.getByRole("region", { name: "Result" });
    await expect(result).toBeVisible({ timeout: 120_000 });
    await expect(page.getByRole("img", { name: "Created GIF" })).toBeVisible();
    const download = page.waitForEvent("download");
    await result.getByRole("button", { name: /^Download .+\.gif$/ }).click();
    expect(ascii(await bytesOf(await download), 0, 6)).toBe("GIF89a");
  });

  test("trims and reframes a video", async ({ page }) => {
    await openTool(page, "/en/trim-video");
    await page.locator('input[type="file"]').setInputFiles(fixture("clip.mp4"));
    const start = page.getByRole("slider", { name: "Trim start" });
    await expect(start).toBeVisible();
    await start.focus();
    for (let i = 0; i < 5; i++) await start.press("ArrowRight");
    await page.getByRole("radio", { name: "1:1" }).click();
    await expect(page.getByText("Result: 240 × 240 px · 0:01.5")).toBeVisible();
    await page.getByRole("button", { name: "Trim video" }).click();
    const result = page.getByRole("region", { name: "Result" });
    const download = page.waitForEvent("download");
    await result.getByRole("button", { name: "Download clip-trimmed.mp4" }).click({ timeout: 120_000 });
    expect(ascii(await bytesOf(await download), 4, 8)).toBe("ftyp");
    const size = await page.getByLabel("Trimmed video").evaluate(
      (video: HTMLVideoElement) =>
        new Promise<number[]>((resolve) => {
          const done = () => resolve([video.videoWidth, video.videoHeight]);
          if (video.readyState >= 1) done();
          else video.addEventListener("loadedmetadata", done, { once: true });
        }),
    );
    expect(size).toEqual([240, 240]);
  });

  test("shows and removes video metadata", async ({ page }) => {
    await openTool(page, "/en/video-metadata");
    await page.locator('input[type="file"]').setInputFiles(fixture("clip.mp4"));
    const details = page.getByRole("region", { name: "Details" });
    await expect(details).toBeVisible({ timeout: 120_000 });
    await expect(details.getByText("Prueba Pliego")).toBeVisible();
    await expect(details.getByText("Ana", { exact: true })).toBeVisible();
    await expect(details.getByText(/H264/)).toBeVisible();
    await page.getByRole("button", { name: "Remove metadata" }).click();
    const result = page.getByRole("region", { name: "Result" });
    const download = page.waitForEvent("download");
    await result.getByRole("button", { name: "Download clip-clean.mp4" }).click({ timeout: 120_000 });
    const text = new TextDecoder("latin1").decode(await bytesOf(await download));
    expect(text).not.toContain("Prueba Pliego");
  });
});

test.describe("remove background", () => {
  test.skip(({ isMobile }) => isMobile, "the AI model runs on desktop only in CI");
  test.setTimeout(180_000);

  test("removes the background on the device", async ({ page }) => {
    const uploads = watchUploads(page);
    await openTool(page, "/en/remove-background");
    await page.locator('input[type="file"]').setInputFiles(fixture("photo.jpg"));
    const download = await downloadFromQueue(page, "photo.jpg");
    expect(download.suggestedFilename()).toBe("photo-no-background.png");
    expect([...(await bytesOf(download)).slice(1, 4)]).toEqual([0x50, 0x4e, 0x47]);
    expect(uploads).toEqual([]);
  });
});

test.describe("Office to PDF", () => {
  test("uploads to the conversion route and retries while the server wakes up", async ({ page }) => {
    let calls = 0;
    await page.route("**/api/office-to-pdf", async (route) => {
      calls++;
      if (calls === 1) return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "serverUnavailable" }) });
      return route.fulfill({ status: 200, contentType: "application/pdf", body: "%PDF-1.7\n%%EOF" });
    });
    await openTool(page, "/es/office-a-pdf");
    await expect(page.getByText("Esta herramienta usa nuestro servidor").first()).toBeVisible();
    await page.locator('input[type="file"]').setInputFiles({ name: "informe.docx", mimeType: "application/octet-stream", buffer: Buffer.from("PK fake docx") });
    await page.getByRole("button", { name: "Subir y convertir 1 archivo" }).click();
    const queue = page.getByRole("region", { name: "Archivos" });
    await expect(queue.getByText("Listo", { exact: true })).toBeVisible({ timeout: 30_000 });
    expect(calls).toBe(2);
    const download = page.waitForEvent("download");
    await queue.getByRole("button", { name: "Descargar informe.docx" }).click();
    expect((await download).suggestedFilename()).toBe("informe.pdf");
  });

  test("explains when the server says no", async ({ page }) => {
    await page.route("**/api/office-to-pdf", (route) =>
      route.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: "serverBusy" }) }),
    );
    await openTool(page, "/en/office-to-pdf");
    await page.locator('input[type="file"]').setInputFiles({ name: "deck.pptx", mimeType: "application/octet-stream", buffer: Buffer.from("PK") });
    await page.getByRole("button", { name: "Upload and convert 1 file" }).click();
    await expect(page.getByText(/too many conversions in a row/)).toBeVisible();
  });
});

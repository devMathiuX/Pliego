import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

let ip = 0;
function upload(file: File | null) {
  const form = new FormData();
  if (file) form.append("file", file);
  // A new IP per request so the rate limiter doesn't interfere.
  return new Request("http://localhost/api/office-to-pdf", { method: "POST", body: form, headers: { "x-real-ip": `10.0.0.${++ip}` } });
}

const docx = () => new File([new Uint8Array([80, 75, 3, 4])], "Informe secreto.docx");

describe("POST /api/office-to-pdf", () => {
  beforeEach(() => vi.stubEnv("GOTENBERG_URL", "https://gotenberg.test/"));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("forwards the file under a neutral name and streams the PDF back", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const sent = (init.body as FormData).get("files") as File;
      expect(sent.name).toBe("document.docx");
      return new Response("%PDF-1.7", { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(upload(docx()));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe("%PDF-1.7");
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://gotenberg.test/forms/libreoffice/convert");
  });

  it("says when the server isn't configured", async () => {
    vi.stubEnv("GOTENBERG_URL", "");
    const response = await POST(upload(docx()));
    expect(response.status).toBe(501);
    expect(await response.json()).toEqual({ error: "serverUnavailable" });
  });

  it("rejects missing, unsupported and oversized files", async () => {
    vi.stubGlobal("fetch", vi.fn());
    expect((await POST(upload(null))).status).toBe(400);
    expect((await POST(upload(new File(["x"], "virus.exe")))).status).toBe(415);
    const big = new File([new Uint8Array(20_000_001)], "big.pptx");
    expect((await POST(upload(big))).status).toBe(413);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("maps upstream failures to error codes", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    expect(await (await POST(upload(docx()))).json()).toEqual({ error: "serverUnavailable" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 400 })));
    const damaged = await POST(upload(docx()));
    expect(damaged.status).toBe(422);
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("fetch failed"))));
    expect((await POST(upload(docx()))).status).toBe(503);
  });

  it("rate-limits by client IP", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("%PDF", { status: 200 })));
    const same = () =>
      POST(new Request("http://localhost/api/office-to-pdf", { method: "POST", body: (() => { const f = new FormData(); f.append("file", docx()); return f; })(), headers: { "x-real-ip": "9.9.9.9" } }));
    for (let i = 0; i < 10; i++) expect((await same()).status).toBe(200);
    const blocked = await same();
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});

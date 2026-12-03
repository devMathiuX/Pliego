import { OFFICE_MAX_BYTES, officeExtension } from "@/lib/office/formats";
import { RateLimiter, clientIp } from "@/lib/server/rate-limit";

/**
 * Office → PDF. The only Pliego feature that sends a file over the network.
 *
 * The file is forwarded to a Gotenberg instance (LibreOffice in a container), the PDF is
 * streamed back, and nothing is written to disk or logged here. Gotenberg deletes its
 * temporary files at the end of each request.
 *
 * Environment:
 *   GOTENBERG_URL                 e.g. https://my-gotenberg.example.com (required)
 *   GOTENBERG_USERNAME/PASSWORD   optional basic auth
 *   OFFICE_RATE_LIMIT             conversions per IP per 10 minutes (default 10)
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const limiter = new RateLimiter(Number(process.env.OFFICE_RATE_LIMIT ?? 10), 10 * 60_000);

function error(status: number, code: string, headers: Record<string, string> = {}) {
  return Response.json({ error: code }, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export async function POST(request: Request): Promise<Response> {
  const gotenberg = process.env.GOTENBERG_URL?.replace(/\/$/, "");
  // 501 (not 503): retrying won't help until the site is configured.
  if (!gotenberg) return error(501, "serverUnavailable");

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > OFFICE_MAX_BYTES + 100_000) return error(413, "tooLarge");

  const wait = limiter.take(clientIp(request.headers));
  if (wait > 0) return error(429, "serverBusy", { "Retry-After": String(wait) });

  let file: File | null = null;
  try {
    const form = await request.formData();
    const value = form.get("file");
    file = value instanceof File ? value : null;
  } catch {
    return error(400, "unsupportedType");
  }
  if (!file) return error(400, "unsupportedType");
  if (file.size > OFFICE_MAX_BYTES) return error(413, "tooLarge");
  const extension = officeExtension(file.name);
  if (!extension) return error(415, "unsupportedType");

  const upstream = new FormData();
  // A neutral name: the original file name never leaves this server.
  upstream.append("files", file, `document.${extension}`);
  const headers: Record<string, string> = {};
  if (process.env.GOTENBERG_USERNAME) {
    headers.Authorization = `Basic ${Buffer.from(`${process.env.GOTENBERG_USERNAME}:${process.env.GOTENBERG_PASSWORD ?? ""}`).toString("base64")}`;
  }

  let response: Response;
  try {
    response = await fetch(`${gotenberg}/forms/libreoffice/convert`, {
      method: "POST",
      body: upstream,
      headers,
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]),
    });
  } catch {
    // Unreachable, or still waking up (free hosts sleep when idle). The client retries.
    return error(503, "serverUnavailable");
  }

  if (response.status === 502 || response.status === 503 || response.status === 504) return error(503, "serverUnavailable");
  if (!response.ok || !response.body) {
    // 400 from LibreOffice usually means a damaged or password-protected document.
    return error(response.status === 400 ? 422 : 502, response.status === 400 ? "decodeFailed" : "unknown");
  }

  return new Response(response.body, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

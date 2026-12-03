import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

/**
 * Locale routing: redirects "/" (and any path without a locale) to /es or /en,
 * based on the NEXT_LOCALE cookie first and the browser's Accept-Language header second.
 */
export default createMiddleware(routing);

export const config = {
  // Skip API routes, Next internals and any file with an extension (icons, wasm, etc.).
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};

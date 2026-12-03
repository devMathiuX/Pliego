/**
 * Copies WASM binaries that libraries load at runtime into public/vendor/, so they are
 * served from Pliego's own domain (no third-party CDN). Runs before `dev` and `build`.
 */
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public", "vendor");
mkdirSync(out, { recursive: true });

const c2paPackage = require.resolve("@contentauth/c2pa-web/package.json");
const { version } = JSON.parse(readFileSync(c2paPackage, "utf8"));
copyFileSync(
  join(dirname(c2paPackage), "dist", "resources", "c2pa_bg.wasm"),
  join(out, `c2pa-${version}.wasm`),
);

console.log(`vendor: c2pa-${version}.wasm`);

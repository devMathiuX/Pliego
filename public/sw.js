/*
 * Pliego service worker: makes the site installable and usable offline once a tool has been used.
 * It only caches the site's own files. It never sees file contents: tools read files in the page,
 * and the one upload (POST /api/office-to-pdf) is not intercepted.
 *
 * - /_next/static and /vendor: cache-first (their URLs change with every build or version).
 * - Page loads: network-first, falling back to the cached copy when offline.
 * - Icons, manifest and other public files: served from cache, refreshed in the background.
 */
const VERSION = "v1";
const STATIC = `pliego-static-${VERSION}`;
const PAGES = `pliego-pages-${VERSION}`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((cache) => cache.addAll(["/es", "/en"]))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("pliego-") && ![STATIC, PAGES].includes(key)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) (await caches.open(STATIC)).put(request, response.clone());
  return response;
}

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response.ok) (await caches.open(PAGES)).put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const home = await caches.match(new URL(request.url).pathname.startsWith("/en") ? "/en" : "/es");
    if (home) return home;
    throw error;
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(STATIC);
  const cached = await cache.match(request);
  const fresh = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached);
  return cached ?? fresh;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  // Partial requests (media seeking) go straight to the network.
  if (request.headers.has("range")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/vendor/")) {
    event.respondWith(cacheFirst(request));
  } else if (request.mode === "navigate") {
    event.respondWith(networkFirst(request));
  } else if (!url.pathname.startsWith("/_next/") && !url.searchParams.has("_rsc")) {
    event.respondWith(staleWhileRevalidate(request));
  }
});

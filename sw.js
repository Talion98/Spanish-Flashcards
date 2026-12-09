// Bump CACHE_VERSION when you want installed phones to drop old caches.
// cards.csv is always fetched network-first, so new rows show up on the
// next online open even if this version does not change.
const CACHE_VERSION = "v1";
const CACHE = `espanol-${CACHE_VERSION}`;

const PRECACHE = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./srs.js",
  "./cards.csv",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./icons/favicon-32.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.endsWith("/cards.csv")) {
    event.respondWith(networkFirst(request, { cacheMode: "no-store" }));
    return;
  }

  event.respondWith(networkFirst(request));
});

async function networkFirst(request, { cacheMode } = {}) {
  const cache = await caches.open(CACHE);
  try {
    const fresh = cacheMode
      ? await fetch(request.url, { cache: cacheMode, credentials: "same-origin" })
      : await fetch(request);
    if (fresh && fresh.ok && !fresh.redirected) {
      await cache.put(request, fresh.clone());
    }
    if (fresh && (fresh.ok || fresh.type === "opaqueredirect")) return fresh;
  } catch {
    // Offline or a failed request. Fall through to the cache.
  }

  const cached = await caches.match(request);
  if (cached) return cached;

  if (request.mode === "navigate") {
    const shell = (await caches.match("./index.html")) || (await caches.match("./"));
    if (shell) return shell;
  }

  return new Response("Offline", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

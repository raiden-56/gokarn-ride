/* Gokarna Ride service worker.
 *
 * - Cache-first for immutable build assets (/_next/static), bundled photos (/images) and icons.
 * - Network-first for navigations of PUBLIC pages, with a cached copy or /offline as fallback.
 * - Never caches private or dynamic areas: /admin, /account, /my-booking, /api, /book,
 *   server actions (POST), RSC/prefetch requests, or any response marked private/no-store.
 */
const VERSION = "v1";
const STATIC_CACHE = `gr-static-${VERSION}`;
const PAGE_CACHE = `gr-pages-${VERSION}`;
const OFFLINE_URL = "/offline";
const MAX_PAGES = 40;

const PRIVATE_PREFIXES = ["/admin", "/account", "/my-booking", "/api", "/book", "/auth"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGE_CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: "reload" })))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("gr-") && k !== STATIC_CACHE && k !== PAGE_CACHE).map((k) => caches.delete(k)));
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => undefined);
      await self.clients.claim();
    })(),
  );
});

function isPrivatePath(pathname) {
  return PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function isStaticAsset(url) {
  return url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/images/") || url.pathname.startsWith("/icons/");
}

function cacheablePage(response) {
  if (!response || !response.ok || response.type !== "basic" || response.redirected) return false;
  const cc = (response.headers.get("Cache-Control") || "").toLowerCase();
  if (cc.includes("private") || cc.includes("no-store")) return false;
  if (response.headers.has("Set-Cookie")) return false;
  return (response.headers.get("Content-Type") || "").includes("text/html");
}

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.headers.has("Authorization")) return;

  // Build assets & bundled photos: cache-first
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        const res = await fetch(request);
        if (res.ok && res.type === "basic") cache.put(request, res.clone());
        return res;
      }),
    );
    return;
  }

  if (request.mode !== "navigate") return; // RSC payloads, prefetches, data: always network
  if (isPrivatePath(url.pathname)) return; // private pages: never cached, no SW involvement

  event.respondWith(
    (async () => {
      try {
        const preload = await event.preloadResponse;
        const res = preload || (await fetch(request));
        if (cacheablePage(res)) {
          const copy = res.clone();
          event.waitUntil(
            caches
              .open(PAGE_CACHE)
              .then((c) => c.put(url.pathname, copy))
              .then(() => trimCache(PAGE_CACHE, MAX_PAGES)),
          );
        }
        return res;
      } catch {
        const cache = await caches.open(PAGE_CACHE);
        return (await cache.match(url.pathname)) || (await cache.match(OFFLINE_URL)) || Response.error();
      }
    })(),
  );
});

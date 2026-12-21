/*
  The Accidental PhDs app: service worker.
  Makes the installed app open quickly:
  - the home page opens from the copy saved on the device and refreshes itself in the background,
    so the next open shows any new content;
  - the site's code, styles, fonts, icons and images are kept on the device after the first visit;
  - other pages (admin, account, calls), data and live updates always come from the network,
    falling back to a friendly offline page when there is no internet.
*/
const VERSION = "v2";
const PAGES = `aphds-pages-${VERSION}`;
const STATIC = `aphds-static-${VERSION}`;
const OFFLINE = "/offline.html";
const MAX_STATIC = 120;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(PAGES)
      .then((c) => c.addAll([OFFLINE]).then(() => c.add("/").catch(() => {})))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== PAGES && k !== STATIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const isStatic = (url) =>
  url.origin === self.location.origin &&
  (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/images/") ||
   url.pathname.startsWith("/icons/") || /\.(?:woff2?|png|jpe?g|webp|svg|ico)$/.test(url.pathname));

async function trim(cache) {
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_STATIC))) await cache.delete(k);
}

/* Saved copy first (instant), refreshed from the network in the background */
async function staleWhileRevalidate(event, cacheName, key) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(key);
  const fresh = fetch(event.request)
    .then(async (res) => {
      if (res.ok && res.type === "basic") {
        await cache.put(key, res.clone());
        if (cacheName === STATIC) await trim(cache);
      }
      return res;
    })
    .catch(() => null);
  if (cached) {
    event.waitUntil(fresh);
    return cached;
  }
  return (await fresh) || (event.request.mode === "navigate" ? caches.match(OFFLINE) : Response.error());
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (req.mode === "navigate") {
    // only the public home page is saved; everything else is personal or live
    if (url.origin === self.location.origin && url.pathname === "/") {
      event.respondWith(staleWhileRevalidate(event, PAGES, "/"));
    } else {
      event.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
    }
    return;
  }
  if (isStatic(url)) event.respondWith(staleWhileRevalidate(event, STATIC, req));
  // APIs, live updates, media and other sites: untouched
});

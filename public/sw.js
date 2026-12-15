/*
  The Accidental PhDs app: service worker.
  Kept deliberately small: pages, data and calls always come from the network (so nothing goes stale);
  the only thing cached is a friendly offline page, shown when a page can't load without internet.
*/
const CACHE = "aphds-v1";
const OFFLINE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, "/icons/icon-192.png"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.mode !== "navigate") return; // APIs, live updates, media: untouched
  event.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
});

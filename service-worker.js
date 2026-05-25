const CACHE_NAME = "car-repair-pwa-v2";
const FILES_TO_CACHE = ["./","./index.html","./app.js","./manifest.json","./icon-192.png","./icon-512.png"];
self.addEventListener("install", event => { event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(FILES_TO_CACHE))); self.skipWaiting(); });
self.addEventListener("activate", event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.map(key => key !== CACHE_NAME ? caches.delete(key) : null)))); self.clients.claim(); });
self.addEventListener("fetch", event => {
  const requestUrl = new URL(event.request.url);
  if (requestUrl.hostname.includes("supabase.co") || requestUrl.hostname.includes("googleapis.com") || requestUrl.hostname.includes("cdn.tailwindcss.com") || requestUrl.hostname.includes("cdn.jsdelivr.net")) {
    event.respondWith(fetch(event.request)); return;
  }
  event.respondWith(caches.match(event.request).then(response => response || fetch(event.request)));
});

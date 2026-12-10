/* Campina POS service worker — static app shell only; never cache API or user records. */
const CACHE_NAME = "campina-pos-shell-v5";
const SCOPE_URL = self.registration.scope;
const APP_SHELL = [
  "./", "./index.html", "./404.html", "./styles.css", "./app.js", "./config.js",
  "./manifest.webmanifest", "./assets/icons/icon-192.png", "./assets/icons/icon-512.png",
  "./assets/brand/campina-logo.png", "./assets/og/campina-pos-og.jpg"
].map(path => new URL(path, SCOPE_URL).href);
const APP_SHELL_SET = new Set(APP_SHELL);
const INDEX_URL = new URL("./index.html", SCOPE_URL).href;
const CONFIG_URL = new URL("./config.js", SCOPE_URL).href;

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL.map(url => new Request(url, { cache:"reload" })))));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith("campina-pos-shell-") && key !== CACHE_NAME).map(key => caches.delete(key))
  )));
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Apps Script API and Google redirects are never cached.

  // The API URL can change between deployments. Always try the network for config.js first.
  if (url.href === CONFIG_URL) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const fresh = await fetch(request, { cache: "no-store" });
        if (fresh.ok && fresh.type === "basic") await cache.put(request, fresh.clone());
        return fresh;
      } catch (error) {
        return (await cache.match(request)) || new Response("Configuration unavailable", { status: 503 });
      }
    })());
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () => {
      const cached = await caches.match(INDEX_URL);
      return cached || new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }));
    return;
  }

  if (!APP_SHELL_SET.has(url.href)) return; // No runtime caching of arbitrary paths or user-specific resources.
  event.respondWith(caches.match(request).then(async cached => {
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && response.type === "basic") {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }
    return response;
  }));
});

/* Network-first app shell. Operational API responses and photos bypass this cache. */
const CACHE_PREFIX = "campina-pos-shell-";
const SCOPE = self.registration.scope;
const CACHE_NAME = `${CACHE_PREFIX}v7:${SCOPE}`;
const SHELL = new Set([
  "./", "./index.html", "./404.html", "./styles.css", "./app.js", "./config.js",
  "./manifest.webmanifest", "./product-media.js", "./assets/fonts/plus-jakarta-sans-latin.woff2",
  "./assets/icons/icon-192.png", "./assets/icons/icon-512.png",
  "./assets/brand/campina-logo.png", "./assets/og/campina-pos-og.jpg"
].map(path => new URL(path, SCOPE).href));
const INDEX = new URL("./index.html", SCOPE).href;
const NOT_FOUND = new URL("./404.html", SCOPE).href;
const PRODUCT_ART_DIR = new URL("./assets/products/", SCOPE).href;
const CONFIG = new URL("./config.js", SCOPE).href;

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(Array.from(SHELL, url => new Request(url, { cache:"reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const obsolete = names.filter(name =>
      name !== CACHE_NAME && (name.startsWith(CACHE_PREFIX) && name.endsWith(`:${SCOPE}`) ||
        /^campina-pos-shell-v[1-5]$/.test(name))
    );
    await Promise.all(obsolete.map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (SHELL.has(url.href)) {
    event.respondWith(networkFirst(request));
  } else if (url.href.startsWith(PRODUCT_ART_DIR) && /^CMP-\d{3}\.webp$/.test(url.href.slice(PRODUCT_ART_DIR.length))) {
    event.respondWith(productArtwork(request));
  } else if (request.mode === "navigate" && url.href.startsWith(SCOPE)) {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(CACHE_NAME);
      // A query string on a known shell page should still open the app offline.
      url.search = "";
      return (await cache.match(url.href)) || (await cache.match(NOT_FOUND)) || offlineResponse();
    }));
  }
});

async function productArtwork(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && response.type === "basic" && response.headers.get("content-type")?.startsWith("image/webp")) {
    try { await cache.put(request, response.clone()); } catch (error) { console.warn("Product image cache update failed", error); }
  }
  return response;
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request, { cache:request.url === CONFIG ? "no-store" : "no-cache" });
    if (!response.ok) return (response.status >= 500 && await cache.match(request)) || response;
    if (response.type === "basic") {
      try { await cache.put(request, response.clone()); } catch (error) { console.warn("App shell cache update failed", error); }
    }
    return response;
  } catch (error) {
    return (await cache.match(request)) ||
      (request.mode === "navigate" && await cache.match(INDEX)) || offlineResponse();
  }
}

function offlineResponse() {
  return new Response("Koneksi offline. App shell belum tersedia.", {
    status:503,
    headers:{ "Content-Type":"text/plain; charset=utf-8" }
  });
}

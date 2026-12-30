/* Network-first app shell. Operational API responses and photos bypass this cache. */
const CACHE_PREFIX = "campina-pos-shell-";
const SCOPE = self.registration.scope;
const CACHE_NAME = `${CACHE_PREFIX}v38:${SCOPE}`;
const SHELL = new Set([
  "./", "./index.html", "./LogIn/", "./LogIn/index.html", "./404.html", "./styles.css", "./app.js", "./config.js",
  "./manifest.webmanifest", "./LogIn/manifest.webmanifest", "./product-media.js", "./field-rules.js", "./field-ui.js", "./assets/fonts/plus-jakarta-sans-latin.woff2",
  "./assets/icons/icon-192.png", "./assets/icons/icon-512.png",
  "./assets/brand/campina-logo.png", "./assets/og/campina-pos-og.jpg",
  "./assets/gimmicks/sugarcone.webp", "./assets/gimmicks/creamBag.webp", "./assets/gimmicks/mangkok.webp",
  "./assets/gimmicks/sticker.webp", "./assets/gimmicks/sendok.webp", "./assets/gimmicks/ganci.webp",
  "./assets/gimmicks/magnet.webp", "./assets/gimmicks/koper.webp"
].map(path => new URL(path, SCOPE).href));
const INDEX = new URL("./index.html", SCOPE).href;
const DESK_URL = new URL("./LogIn/", SCOPE);
const DESK_WITHOUT_SLASH = new URL("./LogIn", SCOPE).pathname;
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

// In-memory handoff keeps a server-anchored clock through a reload while the worker is alive.
const shiftClocks = new Map();
self.addEventListener("message", event => {
  const { kind, owner, grant, elapsed } = event.data || {};
  const reply = event.ports[0];
  if (!reply || typeof owner !== "string" || owner.length > 80) return;
  if (kind === "field-clock-set" && Number.isSafeInteger(grant?.issuedAt) &&
      typeof grant.proof === "string" && Number.isFinite(elapsed) && elapsed >= 0 && elapsed < 40000) {
    shiftClocks.set(owner,{ grant, started:performance.now()-elapsed });
    if (shiftClocks.size > 10) shiftClocks.delete(shiftClocks.keys().next().value);
    reply.postMessage(true);
  } else if (kind === "field-clock-get") {
    const record = shiftClocks.get(owner);
    const age = record ? performance.now()-record.started : Infinity;
    reply.postMessage(age < 72*3600000 ? { grant:record.grant,elapsed:age } : null);
  }
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate" && url.pathname === DESK_WITHOUT_SLASH) {
    const destination = new URL(DESK_URL.href);
    destination.search = url.search;
    event.respondWith(Response.redirect(destination.href, 302));
  } else if (SHELL.has(url.href)) {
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
    await cacheAsset(cache, request, response);
  }
  return response;
}

async function cacheAsset(cache, request, response) {
  try {
    await cache.put(request, response.clone());
  } catch {
    console.warn("Campina POS: service worker could not cache a response.");
  }
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  const controller = new AbortController();
  const timeout = cached ? setTimeout(() => controller.abort(), 2200) : null;
  try {
    const response = await fetch(request, { cache:request.url === CONFIG ? "no-store" : "no-cache", signal:controller.signal });
    clearTimeout(timeout);
    if (!response.ok) return (response.status >= 500 && cached) || response;
    if (response.type === "basic") {
      await cacheAsset(cache, request, response);
    }
    return response;
  } catch (error) {
    return cached || (request.mode === "navigate" && await cache.match(INDEX)) || offlineResponse();
  } finally {
    clearTimeout(timeout);
  }
}

function offlineResponse() {
  return new Response("Koneksi offline. App shell belum tersedia.", {
    status:503,
    headers:{ "Content-Type":"text/plain; charset=utf-8" }
  });
}

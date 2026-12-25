/* Family AI Early Learning Hub Service Worker (offline shell + viewed storybooks/drawings). */

const SHELL_CACHE = "family-shell-v1";
const USER_DATA_CACHE = "family-user-data-v1";
const ACTIVE_CACHES = new Set([SHELL_CACHE, USER_DATA_CACHE]);
const MAX_USER_DATA_ENTRIES = 120;

const SHELL_PRECACHE_URLS = [
  "/",
  "/manifest.webmanifest",
  "/favicon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
];

const NEVER_CACHE_PREFIXES = [
  "/api/auth/",
  "/api/admin/",
  "/api/parent/",
  "/api/media/",
];

function isNeverCachePath(pathname) {
  if (pathname === "/api/health") return true;
  return NEVER_CACHE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isStaticShellAsset(pathname) {
  return (
    pathname.startsWith("/assets/") ||
    pathname.startsWith("/illustrations/") ||
    SHELL_PRECACHE_URLS.includes(pathname)
  );
}

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const excess = keys.length - maxEntries;
  await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)));
}

async function putUserData(request, response) {
  if (!response || !response.ok) return;
  const cache = await caches.open(USER_DATA_CACHE);
  await cache.put(request, response.clone());
  await trimCache(USER_DATA_CACHE, MAX_USER_DATA_ENTRIES);
}

async function networkFirstStorybook(request) {
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      await putUserData(request, response);
    }
    return response;
  } catch (err) {
    const cache = await caches.open(USER_DATA_CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;
    throw err;
  }
}

async function cacheFirstDrawing(request) {
  const cache = await caches.open(USER_DATA_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) {
    await putUserData(request, response);
  }
  return response;
}

async function cacheFirstShellAsset(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) {
    await cache.put(request, response.clone());
  }
  return response;
}

async function networkFirstNavigation(request) {
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      const cache = await caches.open(SHELL_CACHE);
      await cache.put("/", response.clone());
    }
    return response;
  } catch (err) {
    const cache = await caches.open(SHELL_CACHE);
    const fallback = await cache.match("/");
    if (fallback) return fallback;
    throw err;
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_PRECACHE_URLS))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => !ACTIVE_CACHES.has(key)).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event && event.data && event.data.type === "CLEAR_USER_CACHES") {
    event.waitUntil(caches.delete(USER_DATA_CACHE));
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (!request || request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const { pathname } = url;
  if (isNeverCachePath(pathname)) return;

  if (pathname.startsWith("/api/storybooks/")) {
    event.respondWith(networkFirstStorybook(request));
    return;
  }

  if (pathname.startsWith("/api/drawings/")) {
    event.respondWith(cacheFirstDrawing(request));
    return;
  }

  if (pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (isStaticShellAsset(pathname)) {
    event.respondWith(cacheFirstShellAsset(request));
  }
});

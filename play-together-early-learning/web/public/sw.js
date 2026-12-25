/* Family AI Early Learning Hub Service Worker (offline shell + viewed storybooks/drawings). */

const SHELL_CACHE = "family-shell-v1";
const USER_DATA_CACHE = "family-user-data-v1";
let privateEpoch = 0;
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

function clearPrivateCache() {
  privateEpoch += 1;
  return caches.delete(USER_DATA_CACHE);
}

async function networkFirstPrivate(request, clientId) {
  // Only the document that loaded a private resource may replay it offline.
  const epoch = privateEpoch;
  const key = new URL(request.url);
  key.searchParams.set("__family_client", clientId);
  let response;
  try {
    response = await fetch(request);
  } catch (error) {
    const cache = await caches.open(USER_DATA_CACHE);
    const cached = await cache.match(key.href);
    if (cached && epoch === privateEpoch) return cached;
    throw error;
  }

  if (epoch !== privateEpoch) return response;
  try {
    if ([401, 403, 404, 410].includes(response.status)) {
      await clearPrivateCache();
    } else if (response.status === 200 && !response.redirected) {
      const cache = await caches.open(USER_DATA_CACHE);
      if (epoch !== privateEpoch) return response;
      await cache.put(key.href, response.clone());
      const keys = await cache.keys();
      const excess = Math.max(0, keys.length - MAX_USER_DATA_ENTRIES);
      await Promise.all(keys.slice(0, excess).map((entry) => cache.delete(entry)));
    }
  } catch (error) {
    console.warn("Private offline cache unavailable", error);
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
    clearPrivateCache().then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event && event.data && event.data.type === "CLEAR_USER_CACHES") {
    event.waitUntil(clearPrivateCache());
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (!request || request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const { pathname } = url;
  if (isNeverCachePath(pathname)) return;

  if (pathname.startsWith("/api/storybooks/") || pathname.startsWith("/api/drawings/")) {
    if (event.clientId) event.respondWith(networkFirstPrivate(request, event.clientId));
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

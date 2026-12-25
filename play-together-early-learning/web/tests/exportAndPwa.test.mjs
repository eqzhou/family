import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import {
  exportHouseholdArchive,
  parseContentDispositionFilename,
} from "../src/services/exportApi.ts";
import {
  AuthRequiredError,
  setActiveParentPin,
  setAuthRequiredHandler,
} from "../src/services/httpCore.ts";
import {
  PWA_USER_DATA_CACHE_NAME,
  clearPwaUserCaches,
  registerServiceWorker,
} from "../src/services/pwaCache.ts";

const SW_PATH = path.resolve(import.meta.dirname, "../public/sw.js");

test("parseContentDispositionFilename supports quoted, bare, and UTF-8* filenames", () => {
  assert.equal(
    parseContentDispositionFilename('attachment; filename="family-archive-20261225.zip"'),
    "family-archive-20261225.zip",
  );
  assert.equal(
    parseContentDispositionFilename("attachment; filename=family-archive-20261224.zip"),
    "family-archive-20261224.zip",
  );
  assert.equal(
    parseContentDispositionFilename("attachment; filename*=UTF-8''family-archive-20261226.zip"),
    "family-archive-20261226.zip",
  );
  assert.equal(
    parseContentDispositionFilename(null, "fallback.zip"),
    "fallback.zip",
  );
});

test("exportHouseholdArchive sends POST /api/parent/export with CSRF and active PIN", async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = "";
  let capturedInit = null;

  setActiveParentPin("2468");
  globalThis.fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedInit = init;
    return new Response(new Uint8Array([80, 75, 5, 6]), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="family-archive-20261225.zip"',
      },
    });
  };

  try {
    const result = await exportHouseholdArchive();
    assert.equal(capturedUrl, "/api/parent/export");
    assert.equal(capturedInit.method, "POST");
    assert.equal(capturedInit.credentials, "same-origin");
    const headers = new Headers(capturedInit.headers);
    assert.equal(headers.get("X-Requested-With"), "fetch");
    assert.equal(headers.get("X-Parent-Pin"), "2468");
    assert.equal(result.filename, "family-archive-20261225.zip");
    assert.equal(result.blob.size, 4);
  } finally {
    setActiveParentPin("");
    globalThis.fetch = originalFetch;
  }
});

test("exportHouseholdArchive maps 401, 403, 423, and 500 errors cleanly", async () => {
  const originalFetch = globalThis.fetch;
  let authNotified = 0;
  setAuthRequiredHandler(() => {
    authNotified += 1;
  });

  try {
    globalThis.fetch = async () => new Response("", { status: 401 });
    await assert.rejects(() => exportHouseholdArchive(), AuthRequiredError);
    assert.equal(authNotified, 1);

    globalThis.fetch = async () =>
      new Response(JSON.stringify({ detail: "已开启家长门禁，请先验证家长 PIN" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    await assert.rejects(() => exportHouseholdArchive(), /家长门禁/);

    globalThis.fetch = async () => new Response("", { status: 423 });
    await assert.rejects(() => exportHouseholdArchive(), /锁定/);

    globalThis.fetch = async () => new Response("", { status: 500 });
    await assert.rejects(() => exportHouseholdArchive(), /打包导出失败/);
  } finally {
    setAuthRequiredHandler(null);
    globalThis.fetch = originalFetch;
  }
});

function createMockCacheStorage() {
  const stores = new Map();
  const getOrCreate = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const map = stores.get(name);
    return {
      async addAll(urls) {
        for (const u of urls) {
          map.set(u, { ok: true, status: 200, url: u, clone() { return this; } });
        }
      },
      async match(req) {
        const key = typeof req === "string" ? req : req.url;
        return map.get(key);
      },
      async put(req, res) {
        const key = typeof req === "string" ? req : req.url;
        map.set(key, res);
      },
      async keys() {
        return Array.from(map.keys()).map((url) => ({ url }));
      },
      async delete(req) {
        const key = typeof req === "string" ? req : req.url;
        return map.delete(key);
      },
    };
  };
  return {
    stores,
    api: {
      async open(name) {
        return getOrCreate(name);
      },
      async keys() {
        return Array.from(stores.keys());
      },
      async delete(name) {
        return stores.delete(name);
      },
    },
  };
}

function loadServiceWorkerHarness(fetchImpl) {
  const listeners = new Map();
  const mockCaches = createMockCacheStorage();
  const selfObj = {
    location: { origin: "https://family.local" },
    skipWaiting: async () => undefined,
    clients: { claim: async () => undefined },
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
  };
  const context = vm.createContext({
    self: selfObj,
    caches: mockCaches.api,
    fetch: fetchImpl,
    URL,
    Promise,
    Set,
  });
  const code = fs.readFileSync(SW_PATH, "utf-8");
  vm.runInContext(code, context);

  const dispatchFetch = async (request, clientId = "tab-a") => {
    let responded = false;
    let promise = null;
    listeners.get("fetch")({
      clientId,
      request,
      respondWith(p) {
        responded = true;
        promise = p;
      },
    });
    return { responded, response: responded ? await promise : null };
  };

  const dispatchMessage = async (data) => {
    const waits = [];
    listeners.get("message")({
      data,
      waitUntil(p) {
        waits.push(p);
      },
    });
    await Promise.all(waits);
  };

  return { mockCaches, dispatchFetch, dispatchMessage };
}

test("sw.js never caches auth/admin/parent/media/health or non-GET requests", async () => {
  const { mockCaches, dispatchFetch } = loadServiceWorkerHarness(async () => ({
    ok: true,
    status: 200,
    clone() { return this; },
  }));

  const bypassRequests = [
    { method: "GET", url: "https://family.local/api/auth/me" },
    { method: "GET", url: "https://family.local/api/admin/invites" },
    { method: "GET", url: "https://family.local/api/parent/dashboard" },
    { method: "POST", url: "https://family.local/api/parent/export" },
    { method: "GET", url: "https://family.local/api/media/med_1234567890abcdef" },
    { method: "GET", url: "https://family.local/api/health" },
    { method: "POST", url: "https://family.local/api/storybooks/generate" },
    { method: "GET", url: "https://other-origin.example/api/storybooks/1" },
  ];

  for (const req of bypassRequests) {
    const { responded } = await dispatchFetch(req);
    assert.equal(responded, false, `Expected SW to bypass ${req.method} ${req.url}`);
  }
  assert.equal(mockCaches.stores.size, 0);
});

test("sw.js caches storybooks/drawings and clears family-user-data-v1 on CLEAR_USER_CACHES", async () => {
  let online = true;
  const { mockCaches, dispatchFetch, dispatchMessage } = loadServiceWorkerHarness(async (req) => {
    if (!online) throw new Error("offline");
    return {
      ok: true,
      status: 200,
      bodyText: `live:${req.url}`,
      clone() {
        return { ...this };
      },
    };
  });

  const bookReq = { method: "GET", url: "https://family.local/api/storybooks/ch_1/book_1" };
  const liveBook = await dispatchFetch(bookReq);
  assert.equal(liveBook.responded, true);
  assert.equal(liveBook.response.bodyText, `live:${bookReq.url}`);

  online = false;
  const offlineBook = await dispatchFetch(bookReq);
  assert.equal(offlineBook.responded, true);
  assert.equal(offlineBook.response.bodyText, `live:${bookReq.url}`);

  assert.equal(mockCaches.stores.has(PWA_USER_DATA_CACHE_NAME), true);
  await dispatchMessage({ type: "CLEAR_USER_CACHES" });
  assert.equal(mockCaches.stores.has(PWA_USER_DATA_CACHE_NAME), false);
});

test("pwaCache safely degrades without serviceWorker or caches globals", async () => {
  assert.doesNotThrow(() => registerServiceWorker());
  await assert.doesNotReject(() => clearPwaUserCaches());
});

test("private offline responses are document-scoped and revoked by online denials", async () => {
  let status = 200;
  const { dispatchFetch } = loadServiceWorkerHarness(async () => {
    if (!status) throw new Error("offline");
    return { status, ok: status === 200, clone() { return this; } };
  });
  const req = { method: "GET", url: "https://family.local/api/drawings/page.png" };
  assert.equal((await dispatchFetch(req, "")).responded, false);
  await dispatchFetch(req);
  status = 0;
  await assert.rejects(() => dispatchFetch(req, "tab-b"), /offline/);
  assert.equal((await dispatchFetch(req)).response.status, 200);
  status = 401;
  assert.equal((await dispatchFetch(req)).response.status, 401);
  status = 0;
  await assert.rejects(() => dispatchFetch(req), /offline/);
});

test("a late story response cannot refill the cache after logout", async () => {
  let finish;
  const pending = new Promise((resolve) => { finish = resolve; });
  const { dispatchFetch, dispatchMessage, mockCaches } = loadServiceWorkerHarness(() => pending);
  const result = dispatchFetch({ method: "GET", url: "https://family.local/api/storybooks/1" });
  await dispatchMessage({ type: "CLEAR_USER_CACHES" });
  finish({ status: 200, clone() { return this; } });
  await result;
  assert.equal(mockCaches.stores.has(PWA_USER_DATA_CACHE_NAME), false);
});

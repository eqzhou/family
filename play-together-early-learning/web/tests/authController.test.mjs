import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createAuthController, DEFAULT_LOGOUT_ERROR } from "../src/services/authController.ts";
import { AuthRequiredError, requestJson, setAuthRequiredHandler } from "../src/services/httpCore.ts";
import { getCurrentUserId, setCurrentUserId } from "../src/services/userScope.ts";
import { clearStorybookDraft, getStorybookDraft, updateStorybookDraft } from "../src/services/storybookDraft.ts";
import { clearForestTheaterCompleted, readCompletedShows, writeCompletedShows } from "../src/services/theaterStorage.ts";

function makeMemoryStorage(map) {
  return {
    get length() { return map.size; },
    key: (idx) => Array.from(map.keys())[idx] ?? null,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const ALICE = { id: "usr_alice", username: "alice", display_name: "Alice", role: "admin", created_at: "2026-01-01T00:00:00Z" };
const BOB = { id: "usr_bob", username: "bob", display_name: "Bob", role: "member", created_at: "2026-01-02T00:00:00Z" };
const ALICE_QUOTA = {
  user_id: "usr_alice", usage_date: "2026-12-10", ai_calls: 2, image_calls: 1,
  tts_calls: 3, stt_calls: 0, estimated_cost_usd: 0.05, budget_limit_usd: 1.0, ai_call_limit: 50, image_limit: 20,
};
const BOB_QUOTA = { ...ALICE_QUOTA, user_id: "usr_bob", ai_calls: 9 };
const statusFor = (user) => ({ required: true, authenticated: Boolean(user), hasUsers: true, inviteRequired: true, user });

const sessionEntries = new Map();
const localEntries = new Map();
globalThis.window = {
  sessionStorage: makeMemoryStorage(sessionEntries),
  localStorage: makeMemoryStorage(localEntries),
};

function createHarness(apiOverrides = {}) {
  const events = { stopMedia: 0, clearAudio: 0, clearUserCaches: 0 };
  const api = {
    getAuthStatus: async () => statusFor(null),
    loginAccount: async () => ({ authenticated: true, user: ALICE }),
    registerAccount: async () => ({ authenticated: true, user: ALICE }),
    logoutAccount: async () => ({ authenticated: false }),
    getMe: async () => ({ user: ALICE, quota: ALICE_QUOTA }),
    ...apiOverrides,
  };
  const controller = createAuthController({
    api,
    onApplyUserScope: setCurrentUserId,
    onStopMedia: () => { events.stopMedia += 1; },
    onClearAudioCache: () => { events.clearAudio += 1; },
    onClearUserCaches: () => {
      events.clearUserCaches += 1;
      clearStorybookDraft();
      clearForestTheaterCompleted();
    },
  });
  return { controller, events };
}

function createHttpController(apiOverrides = {}) {
  const controller = createAuthController({
    api: {
      getAuthStatus: () => requestJson("/api/auth/status"),
      loginAccount: (req) => requestJson("/api/auth/login", { method: "POST", body: JSON.stringify(req) }),
      registerAccount: (req) => requestJson("/api/auth/register", { method: "POST", body: JSON.stringify(req) }),
      logoutAccount: () => requestJson("/api/auth/logout", { method: "POST", body: "{}" }),
      getMe: () => requestJson("/api/auth/me"),
      ...apiOverrides,
    },
    onApplyUserScope: setCurrentUserId,
    onStopMedia: () => {},
    onClearAudioCache: () => {},
    onClearUserCaches: () => {},
  });
  setAuthRequiredHandler(controller.handleAuthRequired);
  return controller;
}

beforeEach(() => {
  sessionEntries.clear();
  localEntries.clear();
  setCurrentUserId("");
  setAuthRequiredHandler(null);
});

test("logout failure preserves user, scope, and caches, exposes logoutError, and succeeds on retry", async () => {
  let attempt = 0;
  const { controller, events } = createHarness({
    getAuthStatus: async () => (attempt < 2 ? statusFor(ALICE) : statusFor(null)),
    logoutAccount: async () => {
      attempt += 1;
      if (attempt === 1) throw new Error("接口请求失败 (503)");
      return { authenticated: false };
    },
  });

  await controller.login("alice", "secret");
  updateStorybookDraft("child_1", { customIdea: "小狐狸找星星" });
  writeCompletedShows("usr_alice", "child_1", ["show_1"]);

  assert.equal(await controller.logout(), false);
  assert.equal(controller.getState().user?.id, "usr_alice");
  assert.equal(controller.getState().logoutPending, false);
  assert.ok(controller.getState().logoutError?.includes(DEFAULT_LOGOUT_ERROR));
  assert.ok(controller.getState().logoutError?.includes("503"));
  assert.equal(getCurrentUserId(), "usr_alice");
  assert.equal(events.clearUserCaches, 0);
  assert.equal(getStorybookDraft("child_1").customIdea, "小狐狸找星星");
  assert.deepEqual(readCompletedShows("usr_alice", "child_1"), ["show_1"]);

  assert.equal(await controller.logout(), true);
  assert.equal(controller.getState().user, null);
  assert.equal(controller.getState().logoutError, null);
  assert.equal(controller.getState().authStatus?.authenticated, false);
  assert.equal(getCurrentUserId(), "");
  assert.equal(events.clearUserCaches, 1);
  assert.equal(getStorybookDraft("child_1").customIdea, "");
  assert.deepEqual(readCompletedShows("usr_alice", "child_1"), []);
});

test("logout fails when server still reports authenticated === true in response or follow-up status", async () => {
  let phase = 0;
  const { controller, events } = createHarness({
    logoutAccount: async () => {
      phase += 1;
      return { authenticated: phase === 1 };
    },
    getAuthStatus: async () => (phase <= 2 ? statusFor(ALICE) : statusFor(null)),
  });

  await controller.login("alice", "secret");
  updateStorybookDraft("child_1", { customIdea: "未退出的草稿" });

  // Phase 1: logoutAccount returns { authenticated: true }
  assert.equal(await controller.logout(), false);
  assert.equal(controller.getState().user?.id, "usr_alice");
  assert.equal(controller.getState().logoutError, DEFAULT_LOGOUT_ERROR);
  assert.equal(getCurrentUserId(), "usr_alice");
  assert.equal(events.clearUserCaches, 0);

  // Phase 2: logoutAccount returns { authenticated: false }, but getAuthStatus still says authenticated: true
  assert.equal(await controller.logout(), false);
  assert.equal(controller.getState().user?.id, "usr_alice");
  assert.equal(controller.getState().authStatus?.authenticated, true);
  assert.equal(controller.getState().logoutError, DEFAULT_LOGOUT_ERROR);
  assert.equal(getCurrentUserId(), "usr_alice");
  assert.equal(events.clearUserCaches, 0);

  // Phase 3: both confirm authenticated: false -> cleans up and exits
  assert.equal(await controller.logout(), true);
  assert.equal(controller.getState().user, null);
  assert.equal(controller.getState().logoutError, null);
  assert.equal(getCurrentUserId(), "");
  assert.equal(events.clearUserCaches, 1);
});

test("delayed /me after login never resurrects user or userScope once logout or 401 occurred", async () => {
  const meGate1 = deferred();
  const meGate2 = deferred();
  let meCall = 0;
  const { controller } = createHarness({
    getMe: () => (++meCall === 1 ? meGate1.promise : meGate2.promise),
  });

  // Case A: login -> logout completes -> stale /me resolves
  const login1 = controller.login("alice", "secret");
  await Promise.resolve();
  assert.equal(controller.getState().user?.id, "usr_alice");
  assert.equal(await controller.logout(), true);
  assert.equal(controller.getState().user, null);
  assert.equal(getCurrentUserId(), "");

  meGate1.resolve({ user: ALICE, quota: ALICE_QUOTA });
  assert.equal(await login1, null);
  assert.equal(controller.getState().user, null);
  assert.equal(controller.getState().quota, null);
  assert.equal(getCurrentUserId(), "");

  // Case B: login -> 401 handler triggers -> stale /me resolves
  const login2 = controller.login("alice", "secret");
  await Promise.resolve();
  assert.equal(controller.getState().user?.id, "usr_alice");
  controller.handleAuthRequired();
  assert.equal(controller.getState().user, null);
  assert.equal(getCurrentUserId(), "");

  meGate2.resolve({ user: ALICE, quota: ALICE_QUOTA });
  assert.equal(await login2, null);
  assert.equal(controller.getState().user, null);
  assert.equal(controller.getState().quota, null);
  assert.equal(getCurrentUserId(), "");
});

test("delayed /me from register never overwrites a newer account after switch", async () => {
  const aliceMe = deferred();
  let meCall = 0;
  const { controller } = createHarness({
    registerAccount: async () => ({ authenticated: true, user: ALICE }),
    loginAccount: async () => ({ authenticated: true, user: BOB }),
    getMe: () => (++meCall === 1 ? aliceMe.promise : Promise.resolve({ user: BOB, quota: BOB_QUOTA })),
  });

  const regPromise = controller.register({ username: "alice", password: "secret" });
  await Promise.resolve();
  await controller.login("bob", "secret");
  assert.equal(controller.getState().user?.id, "usr_bob");
  assert.equal(getCurrentUserId(), "usr_bob");

  aliceMe.resolve({ user: ALICE, quota: ALICE_QUOTA });
  assert.equal(await regPromise, null);
  assert.equal(controller.getState().user?.id, "usr_bob");
  assert.equal(controller.getState().quota?.ai_calls, 9);
  assert.equal(getCurrentUserId(), "usr_bob");
});

test("refreshAuth discards stale /me after concurrent logout or 401 without getting stuck loading", async () => {
  const meGate1 = deferred();
  const meGate2 = deferred();
  let meCall = 0;
  let statusCall = 0;
  const { controller } = createHarness({
    getAuthStatus: async () => (++statusCall === 1 || statusCall === 3 ? statusFor(ALICE) : statusFor(null)),
    getMe: () => (++meCall === 1 ? meGate1.promise : meGate2.promise),
  });

  // Case A: refreshAuth interrupted by logout
  const refresh1 = controller.refreshAuth();
  await Promise.resolve();
  assert.equal(await controller.logout(), true);
  meGate1.resolve({ user: ALICE, quota: ALICE_QUOTA });
  await refresh1;
  assert.equal(controller.getState().user, null);
  assert.equal(controller.getState().loading, false);
  assert.equal(getCurrentUserId(), "");

  // Case B: refreshAuth interrupted by 401
  const refresh2 = controller.refreshAuth();
  await Promise.resolve();
  controller.handleAuthRequired();
  meGate2.resolve({ user: ALICE, quota: ALICE_QUOTA });
  await refresh2;
  assert.equal(controller.getState().user, null);
  assert.equal(controller.getState().loading, false);
  assert.equal(getCurrentUserId(), "");
});

test("refreshAuth never falls back to status.user when getMe throws AuthRequiredError (401)", async () => {
  const { controller, events } = createHarness({
    getAuthStatus: async () => statusFor(ALICE),
    getMe: async () => { throw new AuthRequiredError("会话已过期"); },
  });

  await controller.refreshAuth();
  assert.equal(controller.getState().user, null);
  assert.equal(controller.getState().quota, null);
  assert.equal(controller.getState().authStatus?.authenticated, false);
  assert.equal(controller.getState().authStatus?.user, null);
  assert.equal(controller.getState().loading, false);
  assert.equal(getCurrentUserId(), "");
  assert.equal(events.clearAudio, 1);
});

test("refreshAuth still falls back to status.user when getMe fails with non-401 error", async () => {
  const { controller } = createHarness({
    getAuthStatus: async () => statusFor(ALICE),
    getMe: async () => { throw new Error("接口请求失败 (503)"); },
  });

  await controller.refreshAuth();
  assert.equal(controller.getState().user?.id, "usr_alice");
  assert.equal(controller.getState().quota, null);
  assert.equal(controller.getState().loading, false);
  assert.equal(getCurrentUserId(), "usr_alice");
});

test("httpCore integration: 401 on /api/auth/me drops session and 401 on /api/auth/logout surfaces logoutError", async (t) => {
  let mode = "me401";
  t.mock.method(globalThis, "fetch", async (url) => {
    const target = String(url);
    if (target.includes("/api/auth/status")) {
      return new Response(JSON.stringify(mode === "me401" ? statusFor(ALICE) : statusFor(null)), { status: 200 });
    }
    if (target.includes("/api/auth/me")) return new Response(JSON.stringify({ detail: "请先登录账号" }), { status: 401 });
    if (target.includes("/api/auth/login")) return new Response(JSON.stringify({ authenticated: true, user: ALICE }), { status: 200 });
    if (target.includes("/api/auth/logout")) return new Response(JSON.stringify({ detail: "网关鉴权异常" }), { status: 401 });
    return new Response(JSON.stringify({ detail: "not found" }), { status: 404 });
  });

  const c1 = createHttpController();
  await c1.refreshAuth();
  assert.equal(c1.getState().user, null);
  assert.equal(c1.getState().loading, false);
  assert.equal(c1.getState().authStatus?.authenticated, false);
  assert.equal(getCurrentUserId(), "");

  mode = "logout401";
  const c2 = createHttpController({ getMe: async () => ({ user: ALICE, quota: ALICE_QUOTA }) });
  await c2.login("alice", "secret");
  assert.equal(await c2.logout(), false);
  assert.equal(c2.getState().user?.id, "usr_alice");
  assert.equal(getCurrentUserId(), "usr_alice");
  assert.ok(c2.getState().logoutError?.includes(DEFAULT_LOGOUT_ERROR));
  assert.ok(c2.getState().logoutError?.includes("网关鉴权异常"));
});

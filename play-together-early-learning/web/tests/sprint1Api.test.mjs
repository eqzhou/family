import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, test } from "node:test";
import { apiClient } from "../src/services/apiClient.ts";
import { AuthRequiredError, LockedGateError, RateLimitError, requestJson, setAuthRequiredHandler, setLockedGateHandler, setRateLimitHandler } from "../src/services/httpCore.ts";

afterEach(() => {
  setAuthRequiredHandler(null);
  setLockedGateHandler(null);
  setRateLimitHandler(null);
});

test("all account, admin, growth and storybook mutations use frozen URLs, JSON names and CSRF", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, method: options?.method ?? "GET", headers: new Headers(options?.headers), body: options?.body ? JSON.parse(options.body) : null });
    return Response.json({});
  });
  const cases = [
    [() => apiClient.updateDisplayName("新名字"), "/api/auth/me", "PATCH", { display_name: "新名字" }],
    [() => apiClient.changePassword("old", "new-password"), "/api/auth/change-password", "POST", { current_password: "old", new_password: "new-password" }],
    [() => apiClient.revokeSession("ses/a"), "/api/auth/sessions/ses%2Fa", "DELETE", null],
    [() => apiClient.revokeOtherSessions(), "/api/auth/sessions/revoke-others", "POST", {}],
    [() => apiClient.setAdminUserStatus("usr/a", false), "/api/admin/users/usr%2Fa/status", "PATCH", { is_active: false }],
    [() => apiClient.resetAdminUserPassword("usr/a", "new-password"), "/api/admin/users/usr%2Fa/reset-password", "POST", { new_password: "new-password" }],
    [() => apiClient.setAdminUserQuota("usr/a", { reset_to_default: true }), "/api/admin/users/usr%2Fa/quota", "PUT", { reset_to_default: true }],
    [() => apiClient.setAdminUserQuota("usr/a", { daily_budget_usd: 0, daily_ai_call_limit: 50, daily_image_limit: 12 }), "/api/admin/users/usr%2Fa/quota", "PUT", { daily_budget_usd: 0, daily_ai_call_limit: 50, daily_image_limit: 12 }],
    [() => apiClient.sendChildHeartbeat("ch/a", { source: "storybook" }), "/api/children/ch%2Fa/heartbeat", "POST", { delta_seconds: 15, source: "storybook" }],
    [() => apiClient.fillMissingStorybookPages("ch/a", "bk/b"), "/api/storybooks/ch%2Fa/bk%2Fb/fill-missing", "POST", { wait_for_images: false }],
    [() => apiClient.repaintStorybookPage("ch/a", "bk/b", 2, "  天蓝色  "), "/api/storybooks/ch%2Fa/bk%2Fb/pages/2/repaint", "POST", { instruction: "天蓝色" }],
    [() => apiClient.repaintStorybookPage("ch/a", "bk/b", 1), "/api/storybooks/ch%2Fa/bk%2Fb/pages/1/repaint", "POST", { instruction: "" }],
  ];
  for (const [invoke, url, method, body] of cases) {
    await invoke();
    const actual = calls.at(-1);
    assert.deepEqual({ url: actual.url, method: actual.method, body: actual.body }, { url, method, body });
    assert.equal(actual.headers.get("X-Requested-With"), "fetch");
  }
});

test("read endpoints retain GET and encode history days, printable subject and seed including zero", async (t) => {
  const urls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    urls.push(url);
    assert.equal(options?.method ?? "GET", "GET");
    return Response.json({});
  });
  await apiClient.listSessions();
  await apiClient.listAdminUsers();
  await apiClient.getChildHistory("ch/a");
  await apiClient.getPrintableWorksheet("ch/a", { seed: 0, subject: "english" });
  await apiClient.getPrintableWorksheet("ch/a");
  assert.deepEqual(urls, ["/api/auth/sessions", "/api/admin/users", "/api/parent/children/ch%2Fa/history?days=14", "/api/printable/ch%2Fa?seed=0&subject=english", "/api/printable/ch%2Fa"]);
});

test("wrong current password (400) preserves login; a protected 401 invalidates it", async (t) => {
  let invalidated = 0;
  setAuthRequiredHandler(() => { invalidated += 1; });
  t.mock.method(globalThis, "fetch", async () => Response.json({ detail: "当前密码不正确" }, { status: 400 }));
  await assert.rejects(apiClient.changePassword("wrong", "new-password"), /当前密码不正确/);
  assert.equal(invalidated, 0);
  t.mock.method(globalThis, "fetch", async () => Response.json({ detail: "请先登录账号" }, { status: 401 }));
  await assert.rejects(apiClient.listSessions(), AuthRequiredError);
  assert.equal(invalidated, 1);
});

test("revoking the current session clears auth immediately; other sessions do not", async (t) => {
  let invalidated = 0;
  setAuthRequiredHandler(() => { invalidated += 1; });
  let wasCurrent = false;
  t.mock.method(globalThis, "fetch", async () => Response.json({ revoked: true, id: "ses", was_current: wasCurrent }));
  await apiClient.revokeSession("ses");
  assert.equal(invalidated, 0);
  wasCurrent = true;
  await apiClient.revokeSession("ses");
  assert.equal(invalidated, 1);
});

test("admin resetting its own password clears auth after the response", async (t) => {
  let invalidated = 0;
  setAuthRequiredHandler(() => { invalidated += 1; });
  t.mock.method(globalThis, "fetch", async () => Response.json({ reset: true, user_id: "me", revoked_sessions: 2 }));
  await apiClient.resetAdminUserPassword("other", "new-password", "me");
  assert.equal(invalidated, 0);
  await apiClient.resetAdminUserPassword("me", "new-password", "me");
  assert.equal(invalidated, 1);
});

test("423 exposes the complete time gate and 429 exposes retry/quota without logging out", async (t) => {
  const gate = { locked: true, elapsed_seconds: 900, effective_limit_seconds: 900, remaining_seconds: 0, message: "请休息" };
  let observedGate;
  let quotaMessage;
  let invalidated = false;
  setLockedGateHandler((next) => { observedGate = next; });
  setRateLimitHandler((message) => { quotaMessage = message; });
  setAuthRequiredHandler(() => { invalidated = true; });
  t.mock.method(globalThis, "fetch", async () => Response.json({ detail: gate }, { status: 423 }));
  await assert.rejects(apiClient.startSession("child"), (error) => error instanceof LockedGateError && error.gate.locked);
  assert.deepEqual(observedGate, gate);
  const quota = { ai_calls: 60 };
  t.mock.method(globalThis, "fetch", async () => Response.json({ detail: "今日 AI 额度已用完，明天会自动恢复！", code: "daily_ai_call_limit_exceeded", retry_after_seconds: 3600, quota }, { status: 429, headers: { "Retry-After": "3600" } }));
  await assert.rejects(apiClient.fillMissingStorybookPages("child", "book"), (error) => {
    assert.ok(error instanceof RateLimitError);
    assert.equal(error.retryAfterSeconds, 3600);
    assert.equal(error.code, "daily_ai_call_limit_exceeded");
    assert.deepEqual(error.quota, quota);
    return true;
  });
  assert.match(quotaMessage, /明天会自动恢复/);
  assert.equal(invalidated, false);
});

test("custom Headers never remove the required CSRF marker", async (t) => {
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    assert.equal(options.credentials, "same-origin");
    const headers = new Headers(options.headers);
    assert.equal(headers.get("X-Requested-With"), "fetch");
    assert.equal(headers.get("X-Test"), "yes");
    return Response.json({ ok: true });
  });
  await requestJson("/api/test", { method: "POST", headers: new Headers({ "X-Test": "yes", "X-Requested-With": "" }), body: "{}" });
});

test("PWA home-screen metadata points to real opaque PNG apple-touch-icon and manifest icons", () => {
  const webRoot = path.resolve(import.meta.dirname, "..");
  const html = readFileSync(path.join(webRoot, "index.html"), "utf8");
  assert.match(html, /rel="apple-touch-icon"[^>]*href="\/apple-touch-icon\.png"/);
  assert.match(html, /name="apple-mobile-web-app-capable"\s+content="yes"/);
  assert.match(html, /rel="manifest"\s+href="\/manifest\.webmanifest"/);
  const manifest = JSON.parse(readFileSync(path.join(webRoot, "public", "manifest.webmanifest"), "utf8"));
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.theme_color, "#FAF5EB");
  for (const file of ["apple-touch-icon.png", "icon-192.png", "icon-512.png"]) {
    assert.ok(statSync(path.join(webRoot, "public", file)).size > 1000);
  }
});

test("a delayed 423 stays bound to its original learning view rather than locking a newly opened child", async (t) => {
  let respond;
  const pending = new Promise((resolve) => { respond = resolve; });
  t.mock.method(globalThis, "fetch", () => pending);
  const seen = [];
  setLockedGateHandler(() => seen.push("original"));
  const request = apiClient.startSession("old-child");
  setLockedGateHandler(() => seen.push("new-child"));
  respond(Response.json({ detail: { locked: true, message: "休息" } }, { status: 423 }));
  await assert.rejects(request, LockedGateError);
  assert.deepEqual(seen, ["original"]);
});

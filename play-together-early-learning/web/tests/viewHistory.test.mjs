import assert from "node:assert/strict";
import { test } from "node:test";
import {
  appBackDistance,
  historyDepth,
  isParentRoute,
  parseViewHistoryRoute,
  routeIdentityKey,
  STUDIO_CHOICES,
  toViewHistoryState,
} from "../src/services/viewHistory.ts";

const child = {
  id: "ch_1", display_name: "果果", age_years: 6, mode: "explorer", avatar_emoji: "🌟",
  interests: [], math_stage: "M0", english_stage: "E0", daily_limit_seconds: 0,
};

test("browser back/forward states round-trip all views and studios using the latest profile", () => {
  const latest = { ...child, display_name: "新名字" };
  const routes = [{ kind: "home" }, { kind: "parent" }, { kind: "printable", childId: child.id },
    { kind: "hub", child }, ...STUDIO_CHOICES.map((studio) => ({ kind: "studio", child, studio }))];
  for (const route of routes) {
    const state = toViewHistoryState(route, "user", 3);
    const restored = parseViewHistoryRoute(structuredClone(state), "user", [latest]);
    assert.deepEqual(restored, "child" in route ? { ...route, child: latest } : route);
    assert.equal(historyDepth(state, "user"), 3);
    assert.ok(!JSON.stringify(state).includes(child.display_name), "do not persist private child snapshots");
  }
});

test("history from other users, deleted children and unknown studios never opens protected views", () => {
  const state = toViewHistoryState({ kind: "studio", child, studio: "vocab_wall" }, "alice");
  assert.equal(parseViewHistoryRoute(state, "bob", [child]), null);
  assert.equal(parseViewHistoryRoute(state, "", [child]), null);
  assert.equal(parseViewHistoryRoute(state, "alice", []), null);
  assert.equal(parseViewHistoryRoute({ ...state, familyRoute: { ...state.familyRoute, studio: "invented" } }, "alice", [child]), null);
  for (const invalid of [null, [], "home", {}, { familyRoute: null }]) {
    assert.equal(parseViewHistoryRoute(invalid, "alice", [child]), null);
  }
});

test("corrupt history depth and account switches cannot navigate outside the current stack", () => {
  for (const depth of [-1, 1.5, Infinity, "1", NaN]) {
    assert.equal(historyDepth({ userId: "alice", depth }, "alice"), 0);
  }
  assert.equal(historyDepth({ userId: "alice", depth: 4 }, "bob"), 0);
  assert.equal(historyDepth(null, "alice"), 0);
});

test("routeIdentityKey stays stable across profile edits and hidden studios fall back to hub", () => {
  const edited = { ...child, display_name: "新名字", mode: "director", hidden_studios: ["vocab_wall"] };
  assert.equal(
    routeIdentityKey({ kind: "hub", child }),
    routeIdentityKey({ kind: "hub", child: edited }),
  );
  assert.equal(
    routeIdentityKey({ kind: "studio", child, studio: "math" }),
    routeIdentityKey({ kind: "studio", child: edited, studio: "math" }),
  );
  assert.notEqual(
    routeIdentityKey({ kind: "studio", child, studio: "math" }),
    routeIdentityKey({ kind: "studio", child, studio: "english" }),
  );
  const state = toViewHistoryState({ kind: "studio", child, studio: "vocab_wall" }, "alice", 2);
  assert.deepEqual(parseViewHistoryRoute(state, "alice", [edited]), { kind: "hub", child: edited });
});

test("in-app returns use the browser cursor and skip nested studios without leaving the app", () => {
  const keys = ["home", "hub", "dictionary", "english", "hub", "drawing"];
  assert.equal(appBackDistance(keys, 3, "hub"), 2);
  assert.equal(appBackDistance(keys, 5, "hub"), 1);
  assert.equal(appBackDistance(keys, 1, "home"), 1);
  assert.equal(appBackDistance(keys, 2, "drawing"), 0);
  assert.equal(appBackDistance(keys, 0, "home"), 0);
  assert.equal(appBackDistance(keys, 20, "home"), 0);
});

test("printable history entries require the same parent gate as the console", () => {
  const state = toViewHistoryState({ kind: "printable", childId: child.id, weakOnly: true }, "alice", 2);
  assert.ok(isParentRoute(parseViewHistoryRoute(state, "alice", [child]).kind));
  assert.ok(isParentRoute("parent"));
  assert.equal(isParentRoute("studio"), false);
});

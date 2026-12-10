import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildInviteUrl,
  readInviteCodeFromSearch,
  stripInviteFromUrl,
  stripInviteQueryParam,
} from "../src/services/inviteLink.ts";

test("invite links decode, trim and uppercase only the invite parameter", () => {
  assert.equal(readInviteCodeFromSearch("?invite=%20hello-2026%20&tab=login"), "HELLO-2026");
  assert.equal(readInviteCodeFromSearch("?invite=%E5%AE%B6%E5%BA%AD%26a%2Bb"), "家庭&A+B");
  for (const search of ["", "?invite=", "?invite=%20%20", "?other=invite"]) {
    assert.equal(readInviteCodeFromSearch(search), "");
  }
});

test("standard invitation URL escapes reserved characters and uses the origin root", () => {
  const link = buildInviteUrl("https://family.example/", "A B&?+#");
  assert.equal(link, "https://family.example/?invite=A%20B%26%3F%2B%23");
  assert.equal(readInviteCodeFromSearch(new URL(link).search), "A B&?+#");
});

test("successful auth query cleanup preserves SPA history without pushing an entry", (t) => {
  const state = { familyRoute: { kind: "home" }, userId: "user", depth: 0 };
  const calls = [];
  const previous = globalThis.window;
  globalThis.window = {
    history: { state, replaceState: (...args) => calls.push(args) },
    location: { pathname: "/", search: "?invite=CODE" },
  };
  t.after(() => {
    if (previous === undefined) Reflect.deleteProperty(globalThis, "window");
    else globalThis.window = previous;
  });
  stripInviteQueryParam();
  assert.deepEqual(calls, [[state, "", "/"]]);
});

test("stripInviteFromUrl drops only the invite parameter when entering authenticated navigation", () => {
  assert.equal(stripInviteFromUrl("https://family.example/?invite=FAM-2026"), "/");
  assert.equal(stripInviteFromUrl("https://family.example/?invite=FAM-2026&tab=home#top"), "/?tab=home#top");
  assert.equal(stripInviteFromUrl("https://family.example/?foo=1"), "/?foo=1");
});

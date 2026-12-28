import assert from "node:assert/strict";
import test from "node:test";

import { progressApi } from "../src/services/progressApi.ts";
import {
  computeWishProgress,
  formatLocalDateKey,
  formatRelativeResumeTime,
  mergeUniqueShowIds,
  readCursorNumber,
  readCursorString,
  readCursorStringArray,
} from "../src/services/resumeUi.ts";

test("resumeUi formats local date keys, relative timestamps, typed cursors, merges shows, and computes wish progress", () => {
  const earlyMorningLocal = new Date(2026, 11, 11, 0, 30, 0);
  assert.equal(formatLocalDateKey(earlyMorningLocal), "2026-12-11");
  const now = new Date("2026-12-11T17:00:00+08:00");
  assert.equal(formatRelativeResumeTime("2026-12-11T16:59:30+08:00", now), "刚刚");
  assert.equal(formatRelativeResumeTime("2026-12-11T16:45:00+08:00", now), "15 分钟前");
  assert.equal(formatRelativeResumeTime("2026-12-11T14:00:00+08:00", now), "3 小时前");
  assert.equal(formatRelativeResumeTime("2026-12-10T16:00:00+08:00", now), "昨天");
  assert.equal(formatRelativeResumeTime("invalid", now), "刚刚");

  const cursor = { tab: "clock", page_idx: 3, collected_props: ["apple", "", 123, "bear"] };
  assert.equal(readCursorString(cursor, "tab"), "clock");
  assert.equal(readCursorString(cursor, "missing"), "");
  assert.equal(readCursorNumber(cursor, "page_idx"), 3);
  assert.equal(readCursorNumber(cursor, "tab"), null);
  assert.deepEqual(readCursorStringArray(cursor, "collected_props"), ["apple", "bear"]);

  assert.deepEqual(
    mergeUniqueShowIds(["dino_picnic", "fruit_shop"], ["fruit_shop", "magic_bus"]),
    ["fruit_shop", "magic_bus", "dino_picnic"],
  );

  assert.deepEqual(computeWishProgress(6, 10), { pct: 60, remaining: 4, ready: false });
  assert.deepEqual(computeWishProgress(15, 10), { pct: 100, remaining: 0, ready: true });
});

test("resume dates count local midnights across month and year boundaries", () => {
  const now = new Date(2027, 0, 1, 1, 0);
  assert.equal(formatRelativeResumeTime(new Date(2026, 11, 31, 22).toISOString(), now), "昨天");
  assert.equal(formatRelativeResumeTime(new Date(2026, 11, 30, 23).toISOString(), now), "2 天前");
  assert.equal(formatRelativeResumeTime(new Date(2026, 11, 24, 23).toISOString(), now), "12月24日");
});

test("progressApi calls encoded stars, wishes, and resume endpoints with CSRF header", async () => {
  const calls = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({
      url: String(url),
      method: init.method ?? "GET",
      csrf: new Headers(init.headers).get("X-Requested-With"),
      body: init.body ? JSON.parse(String(init.body)) : null,
    });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    await progressApi.getChildStars("ch/1", 15);
    await progressApi.awardChildStar("ch/1", {
      source: "math_lab",
      delta: 1,
      reasonZh: "快闪识数",
      sourceKey: "k1",
    });
    await progressApi.grantParentBonusStars("ch/1", { delta: 3, reasonZh: "自己收拾书包" });
    await progressApi.createChildWish("ch/1", { titleZh: "去公园", costStars: 20, iconKey: "frog" });
    await progressApi.redeemChildWish("ch/1", "w/1");
    await progressApi.upsertChildResume("ch/1", "storybook", {
      titleZh: "短篇绘本屋",
      subtitleZh: "第 3/5 页",
      cursor: { book_id: "bk1", page_idx: 2 },
    });
  } finally {
    globalThis.fetch = origFetch;
  }

  assert.deepEqual(
    calls.map((c) => [c.method, c.url, c.csrf]),
    [
      ["GET", "/api/children/ch%2F1/stars?limit=15", "fetch"],
      ["POST", "/api/children/ch%2F1/stars/award", "fetch"],
      ["POST", "/api/parent/children/ch%2F1/stars/bonus", "fetch"],
      ["POST", "/api/parent/children/ch%2F1/wishes", "fetch"],
      ["POST", "/api/parent/children/ch%2F1/wishes/w%2F1/redeem", "fetch"],
      ["PUT", "/api/children/ch%2F1/resume/storybook", "fetch"],
    ],
  );
  assert.deepEqual(calls[5].body, {
    title_zh: "短篇绘本屋",
    subtitle_zh: "第 3/5 页",
    cursor: { book_id: "bk1", page_idx: 2 },
  });
});

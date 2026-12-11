import assert from "node:assert/strict";
import test from "node:test";

import { growthApi } from "../src/services/growthApi.ts";
import {
  buildReviewDueLookup,
  describeWeekDelta,
  formatWeekRange,
  reviewReasonTag,
} from "../src/services/weeklySummaryUi.ts";

test("growthApi encodes childId for review-queue and weekly-summary GET endpoints", async () => {
  const seen = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    seen.push({ url: String(url), method: init.method ?? "GET" });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    await growthApi.getChildReviewQueue("ch/1");
    await growthApi.getChildWeeklySummary("ch/1");
  } finally {
    globalThis.fetch = origFetch;
  }
  assert.deepEqual(seen, [
    { url: "/api/children/ch%2F1/review-queue", method: "GET" },
    { url: "/api/parent/children/ch%2F1/weekly-summary", method: "GET" },
  ]);
});

test("weeklySummaryUi formats week ranges, WoW deltas, and due-review badges", () => {
  assert.equal(formatWeekRange("2026-12-05", "2026-12-11"), "12 月 5 日 – 12 月 11 日");
  assert.deepEqual(describeWeekDelta(0, 0), { tone: "flat", text: "本周新起步" });
  assert.deepEqual(describeWeekDelta(300, 0), { tone: "up", text: "本周新开启学习" });
  assert.deepEqual(describeWeekDelta(30, 300), { tone: "flat", text: "与上周基本持平" });
  assert.deepEqual(describeWeekDelta(360, 300), { tone: "up", text: "较上周 +6 分钟" });
  assert.deepEqual(describeWeekDelta(-180, 300), { tone: "down", text: "较上周 -3 分钟" });

  assert.equal(reviewReasonTag("struggled"), "重点巩固");
  assert.equal(reviewReasonTag("overdue"), "到期复习");
  assert.equal(reviewReasonTag("due_today"), "今日复习");

  const lookup = buildReviewDueLookup({
    child_id: "c1",
    as_of_date: "2026-12-11",
    due_total: 2,
    math_due_count: 1,
    english_due_count: 1,
    math_due: [
      {
        domain: "math",
        skill_id: "bonds_10",
        label: "凑 10",
        level: 1,
        due_reason: "overdue",
        overdue_days: 3,
        next_review_date: "2026-12-08",
        priority_score: 65,
        last_practiced: "2026-12-05T10:00:00+08:00",
      },
    ],
    english_due: [
      {
        domain: "english",
        skill_id: "apple",
        label: "apple",
        level: 0,
        due_reason: "struggled",
        overdue_days: 0,
        next_review_date: "2026-12-11",
        priority_score: 112,
        last_practiced: "2026-12-11T10:00:00+08:00",
      },
    ],
    recommended_track: "english",
  });
  assert.equal(lookup.get("math:bonds_10")?.due_reason, "overdue");
  assert.equal(lookup.get("english:apple")?.due_reason, "struggled");
});

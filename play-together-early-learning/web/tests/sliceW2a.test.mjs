import assert from "node:assert/strict";
import test from "node:test";

import { apiClient } from "../src/services/apiClient.ts";
import { computeMinCoinCount, isOptimalCoinCombo } from "../src/visualizers/labs/miniShopData.ts";
import { addMinutes12h, snapAngleToHour, snapAngleToMinute } from "../src/visualizers/spatial/clockDialUtils.ts";
import { DAILY_STORIES, formatTimeZh, randomTimeChallenge } from "../src/visualizers/spatial/clockData.ts";
import { buildPuzzleGridCells } from "../src/visualizers/spatial/hundredBoardUtils.ts";
import { createQueueChallenge } from "../src/visualizers/spatial/ordinalQueueUtils.ts";
import { SYMMETRY_TEMPLATES } from "../src/visualizers/spatial/symmetryTemplates.ts";
import { EXTENDED_SHAPES, POSITIONS } from "../src/visualizers/toddler/toddlerShapeData.ts";
import { buildOrderRound } from "../src/visualizers/toddler/toddlerSizeUtils.ts";
import { SORT_THEMES } from "../src/visualizers/toddler/toddlerSortThemes.ts";

test("miniShopData computes minimal coin counts and detects smart cashier combos", () => {
  assert.equal(computeMinCoinCount(17, 10), 3); // 10 + 5 + 2
  assert.equal(computeMinCoinCount(8, 10), 3); // 5 + 2 + 1
  assert.equal(isOptimalCoinCombo([10, 5, 2], 17, 10), true);
  assert.equal(isOptimalCoinCombo([10, 5, 1, 1], 17, 10), false);
  assert.equal(isOptimalCoinCombo([5, 2], 8, 10), false);
});

test("clockDialUtils snaps angles across L1/L2/L3 and handles elapsed time across 12", () => {
  assert.equal(snapAngleToMinute(175, 1), 0);
  assert.equal(snapAngleToMinute(175, 2), 30);
  assert.equal(snapAngleToMinute(350, 2), 0);
  assert.equal(snapAngleToMinute(88, 3), 15);
  assert.equal(snapAngleToMinute(272, 3), 45);
  assert.equal(snapAngleToHour(0), 12);
  assert.equal(snapAngleToHour(92), 3);
  assert.deepEqual(addMinutes12h(11, 30, 60), { hour: 12, minute: 30 });
  assert.deepEqual(addMinutes12h(12, 30, 30), { hour: 1, minute: 0 });
  assert.equal(formatTimeZh(3, 15), "3 点一刻");
  const coveredHours = new Set(DAILY_STORIES.map((s) => s.hour));
  assert.equal(coveredHours.size, 12);
  assert.ok(randomTimeChallenge(undefined, 3).hour >= 1);
});

test("ordinalQueueUtils, symmetryTemplates, and hundredBoardUtils cover all 3 tiers", () => {
  const l1 = createQueueChallenge(1);
  assert.equal(l1.level, 1);
  const l2 = createQueueChallenge(2);
  assert.equal(l2.level, 2);
  const l3 = createQueueChallenge(3);
  assert.equal(l3.kind, "total_both_sides");
  assert.equal(l3.countK, l3.leftRank + l3.rightRank - 1);

  assert.ok(SYMMETRY_TEMPLATES.length >= 12);
  assert.ok(SYMMETRY_TEMPLATES.some((t) => t.level === 1));
  assert.ok(SYMMETRY_TEMPLATES.some((t) => t.level === 2));
  assert.ok(SYMMETRY_TEMPLATES.some((t) => t.level === 3 && t.axis === "horizontal"));

  const p1 = buildPuzzleGridCells(45, 1);
  const p2 = buildPuzzleGridCells(45, 2);
  const p3 = buildPuzzleGridCells(45, 3);
  assert.equal(p1.filter((c) => c.hidden).length, 0);
  assert.equal(p2.filter((c) => c.hidden).length, 2);
  assert.equal(p3.filter((c) => c.hidden).length, 2);
});

test("toddler W2A catalogs provide 8+ sort themes (incl 3-basket), 7 shapes, 6 positions, 2-item size", () => {
  assert.ok(SORT_THEMES.length >= 8);
  assert.ok(SORT_THEMES.some((t) => t.buckets.length === 3));
  assert.equal(EXTENDED_SHAPES.length, 7);
  assert.equal(POSITIONS.length, 6);
  const twoRound = buildOrderRound("length", true);
  assert.equal(twoRound.tokens.length, 2);
  assert.notEqual(twoRound.tokens[0].rank, twoRound.expectedRanks[0]);
});

test("apiClient swapDirectorCard and optional difficulty query param work cleanly", async () => {
  const calls = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? "GET", body: init.body ? JSON.parse(String(init.body)) : null });
    return new Response(JSON.stringify({ director_card: { card_id: "c2" } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    await apiClient.getMathLabChallenge("ch_1", "compare_diff", undefined, { compareKind: "move_to_equal" });
    await apiClient.swapDirectorCard("s1", "step-0", { scene: "meal", excludeTitles: ["t1"] });
  } finally {
    globalThis.fetch = origFetch;
  }
  assert.equal(calls[0].url, "/api/math-labs/ch_1/challenge?lab=compare_diff&compare_kind=move_to_equal");
  assert.equal(calls[1].url, "/api/sessions/s1/steps/step-0/swap");
  assert.equal(calls[1].method, "POST");
  assert.deepEqual(calls[1].body, { scene: "meal", exclude_titles: ["t1"] });
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { buildGrowthBars, formatLearningDuration, formatReportDate, formatTrendDate, summarizeGrowth } from "../src/services/historyTrend.ts";

const sessions = Array.from({ length: 14 }, (_, index) => ({
  child_id: "ch_1", session_date: `2026-12-${String(index + 1).padStart(2, "0")}`,
  elapsed_seconds: index === 0 ? 3600 : index === 13 ? 30 : 0,
  bonus_seconds: 300, completed_missions: index === 0 ? 2 : index === 5 ? 1 : 0,
}));

test("14-day growth totals include mission-only active days and exclude awarded bonus time", () => {
  assert.deepEqual(summarizeGrowth({ sessions }), { totalElapsedSeconds: 3630, totalCompletedMissions: 3, activeDays: 3 });
  assert.deepEqual(summarizeGrowth(null), { totalElapsedSeconds: 0, totalCompletedMissions: 0, activeDays: 0 });
});

test("trend bars preserve all fourteen ordered dates, zero days, peaks and sub-minute days", () => {
  const bars = buildGrowthBars(sessions);
  assert.equal(bars.length, 14);
  assert.deepEqual(bars.map((bar) => bar.date), sessions.map((day) => day.session_date));
  assert.equal(bars[0].heightPercent, 100);
  assert.equal(bars[1].heightPercent, 0);
  assert.equal(bars[13].minutes, 0.5);
  assert.ok(bars[13].heightPercent > 0);
  assert.deepEqual(buildGrowthBars([]), []);
});

test("growth duration and date formatting handle zero, short lessons and hour boundaries", () => {
  for (const [seconds, expected] of [[-5, "0 分钟"], [0, "0 分钟"], [30, "不足 1 分钟"], [60, "1 分钟"], [3600, "1 小时"], [3660, "1 小时 1 分钟"]]) {
    assert.equal(formatLearningDuration(seconds), expected);
  }
  assert.equal(formatTrendDate("2026-12-10"), "12/10");
  assert.equal(formatReportDate("2026-12-10"), "12 月 10 日");
  assert.equal(formatTrendDate("invalid"), "--");
  assert.equal(formatReportDate("invalid"), "invalid");
});

import assert from "node:assert/strict";
import test from "node:test";

import { apiClient } from "../src/services/apiClient.ts";
import { resolveReviewItemRoute } from "../src/services/reviewRouting.ts";
import {
  applyMasteryToVocabList,
  countDueVocabWords,
  filterVocabWords,
} from "../src/services/vocabWallFilter.ts";
import { buildClockReadChoices, randomTimeChallenge } from "../src/visualizers/spatial/clockData.ts";
import { pickNextShape, SHAPES, shuffleList } from "../src/visualizers/toddler/toddlerShapeUtils.ts";

const sampleVocab = [
  {
    id: "cat",
    word: "cat",
    category: "animal",
    stage: "E0",
    icon_key: "cat",
    color_hex: "#F59E0B",
    phonics_sound: "/k/ cat",
    cvc_letters: ["c", "a", "t"],
    mastery_level: 0,
    practiced_count: 1,
    streak: 1,
    wrong_streak: 0,
    needs_review: false,
    due_for_review: false,
  },
  {
    id: "apple",
    word: "apple",
    category: "food",
    stage: "E0",
    icon_key: "apple",
    color_hex: "#EF4444",
    phonics_sound: "/a/ apple",
    cvc_letters: [],
    mastery_level: 1,
    practiced_count: 4,
    streak: 0,
    wrong_streak: 2,
    needs_review: true,
    due_for_review: true,
  },
];

test("vocabWallFilter handles due_review/CVC pills and applies real backend mastery without fake optimism", () => {
  assert.equal(countDueVocabWords(sampleVocab), 1);
  assert.deepEqual(
    filterVocabWords(sampleVocab, {
      activeCat: "all",
      activeStage: "ALL",
      onlyUnmastered: false,
      onlyDueReview: true,
      onlyCvc: false,
    }).map((w) => w.id),
    ["apple"],
  );
  assert.deepEqual(
    filterVocabWords(sampleVocab, {
      activeCat: "all",
      activeStage: "ALL",
      onlyUnmastered: false,
      onlyDueReview: false,
      onlyCvc: true,
    }).map((w) => w.id),
    ["cat"],
  );

  // Real backend returns level=0, streak=2 -> UI must keep level=0 and reflect streak=2.
  const updated = applyMasteryToVocabList(
    sampleVocab,
    "cat",
    {
      child_id: "sister",
      domain: "english",
      skill_id: "cat",
      level: 0,
      streak: 2,
      wrong_streak: 0,
      total_attempts: 2,
      correct_attempts: 2,
      needs_review: false,
      last_practiced: "2026-12-19T10:00:00+08:00",
    },
    { wasDueCleared: true },
  );
  const cat = updated.find((w) => w.id === "cat");
  assert.equal(cat.mastery_level, 0);
  assert.equal(cat.streak, 2);
  assert.equal(cat.due_for_review, false);
});

test("resolveReviewItemRoute routes directly to target_studio and target_tab with safe fallback", () => {
  assert.deepEqual(
    resolveReviewItemRoute(
      {
        domain: "math",
        skill_id: "clock_time",
        label: "小闹钟",
        level: 1,
        due_reason: "struggled",
        overdue_days: 0,
        next_review_date: "2026-12-19",
        priority_score: 108,
        last_practiced: null,
        target_studio: "spatial_time",
        target_tab: "clock",
      },
      "math",
    ),
    { studio: "spatial_time", cursor: { tab: "clock" } },
  );
  assert.deepEqual(
    resolveReviewItemRoute(
      {
        domain: "english",
        skill_id: "cvc_word_family",
        label: "CVC",
        level: 0,
        due_reason: "due_today",
        overdue_days: 0,
        next_review_date: "2026-12-19",
        priority_score: 29,
        last_practiced: null,
        target_studio: "phonics_lab",
        target_tab: "family",
      },
      "english",
    ),
    { studio: "phonics_lab", cursor: { tab: "family" } },
  );
  assert.deepEqual(resolveReviewItemRoute(undefined, "math"), { studio: "math" });
  assert.deepEqual(
    resolveReviewItemRoute(
      {
        domain: "math",
        skill_id: "unknown",
        label: "x",
        level: 0,
        due_reason: "due_today",
        overdue_days: 0,
        next_review_date: "2026-12-19",
        priority_score: 1,
        last_practiced: null,
        target_studio: "nonexistent_studio",
        target_tab: "foo",
      },
      "math",
    ),
    { studio: "math" },
  );
});

test("clockData and toddlerShapeUtils prevent immediate repeats and preserve items on shuffle", () => {
  const first = randomTimeChallenge();
  for (let i = 0; i < 10; i += 1) {
    assert.notEqual(randomTimeChallenge(first.storyZh).storyZh, first.storyZh);
  }
  const choices = buildClockReadChoices({ hour: 8, minute: 30, storyZh: "test" });
  assert.equal(choices.length, 3);
  assert.ok(choices.some((c) => c.hour === 8 && c.minute === 30));

  for (const prev of SHAPES) {
    assert.notEqual(pickNextShape(prev.id, () => 0).id, prev.id);
    assert.notEqual(pickNextShape(prev.id, () => 0.99).id, prev.id);
  }
  const shuffled = shuffleList([1, 2, 3, 4], () => 0.25);
  assert.deepEqual([...shuffled].sort(), [1, 2, 3, 4]);
});

test("apiClient forwards real attempt_number and correct:false for math and english labs", async () => {
  const calls = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), body: JSON.parse(String(init.body ?? "{}")) });
    return new Response(JSON.stringify({ mastery: { level: 0, streak: 0 } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    await apiClient.recordMathLabPractice("ch_1", {
      skillId: "clock_time",
      correct: false,
      attemptNumber: 3,
      detailNote: "miss",
    });
    await apiClient.recordEnglishLabPractice("ch_1", {
      skillId: "apple",
      correct: false,
      attemptNumber: 2,
      detailNote: "vocab_wall_miss:cat",
    });
  } finally {
    globalThis.fetch = origFetch;
  }
  assert.deepEqual(calls, [
    {
      url: "/api/math-labs/ch_1/record",
      body: { skill_id: "clock_time", correct: false, attempt_number: 3, detail_note: "miss" },
    },
    {
      url: "/api/english/ch_1/lab/record",
      body: {
        skill_id: "apple",
        correct: false,
        attempt_number: 2,
        detail_note: "vocab_wall_miss:cat",
      },
    },
  ]);
});

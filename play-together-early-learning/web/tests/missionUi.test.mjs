import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRealWorldTransferTip,
  feedbackAudio,
  getQuestion,
  getReviewItem,
  isWindDownGate,
  recommendEyeCareSeconds,
  withCompletedStep,
} from "../src/services/missionUi.ts";
import { apiClient } from "../src/services/apiClient.ts";
import { describeResume } from "../src/services/resumeUi.ts";
import { buildStudioCatalog } from "../src/data/studioCatalog.ts";
import {
  FLASH_ROUND_SIZE,
  isFlashRoundComplete,
  recordFlashSolved,
  summarizeFlashRound,
} from "../src/visualizers/labs/flashRoundProgress.ts";

const math = {
  step_id: "math", completed: false,
  math_problem: {
    prompt_zh: "哪边更多？", skill_title_zh: "比多少", expected_answer: "右边",
    socratic_hints: ["数一数", "右边有四个，更多。"], visual_spec: { kind: "compare_groups", icon_key: "cat" },
  },
};
const english = {
  step_id: "en", completed: true, outcome: "guided",
  english_activity: {
    kind: "listen_pick", answer_word_id: "cat", spoken_english: "Find the cat.",
    options: [{ id: "duck", word: "duck" }, { id: "cat", word: "cat", icon_key: "cat" }],
  },
};

test("original question, hints and bilingual demo play separately", () => {
  const feedback = { coach_feedback_zh: "数一数", spoken_english_replay: "cat", correct: false };
  assert.equal(getQuestion(math).audio.text, "哪边更多？");
  assert.deepEqual(feedbackAudio(feedback), [{ text: "数一数", lang: "zh-CN" }]);
  assert.deepEqual(feedbackAudio({ ...feedback, step_completed: true }).map((c) => c.lang), ["zh-CN", "en-US"]);
  assert.deepEqual(feedbackAudio({ ...feedback, correct: true }).map((c) => c.lang), ["en-US", "zh-CN"]);
});

test("review keeps restored outcomes, includes the final answer, excludes skipped or unfinished items", () => {
  const session = [english, math];
  const completed = withCompletedStep(session, 1, true);
  assert.equal(getReviewItem(session[1]), null);
  assert.equal(getReviewItem({ ...english, outcome: "skipped" }), null);
  const [word, count] = completed.map(getReviewItem);
  assert.equal(word.guided, true);
  assert.deepEqual(word.audio.map((c) => c.text), ["cat", "Find the cat."]);
  assert.equal(count.guided, false);
  assert.equal(count.detail, "右边有四个，更多。");
  assert.equal(getReviewItem(withCompletedStep(session, 1, false)[1]).guided, true);
});

test("CVC, pattern and robot review use the actual target, avoiding raw icon IDs in speech", () => {
  const cvc = getReviewItem({ ...english, english_activity: {
    kind: "cvc_blend", spoken_english: "c a t", cvc_target: { word: "cat", icon_key: "cat" },
  } });
  assert.equal(cvc.audio[0].style, "phonics_clear");
  assert.equal(cvc.audio[1].style, "phonics_clear");
  const pattern = getReviewItem({ ...math, completed: true, math_problem: {
    expected_answer: "duck", prompt_zh: "谁来排队？", visual_spec: { kind: "pattern_train" },
  } });
  assert.equal(pattern.icon, "duck");
  assert.equal(pattern.audio[0].text, "谁来排队？");
  const robot = getReviewItem({ completed: true, buggy_robot: { explain_fix_zh: "一起凑十。" } });
  assert.equal(robot.detail, "一起凑十。");
});

test("short story recap plays each page in reading order without requiring picture options", () => {
  const story = (pages) => getReviewItem({ ...english, english_activity: {
    kind: "micro_story", story_pages: pages, options: [],
  } });
  assert.equal(story([]), null);
  const item = story([{ icon_key: "duck", english_text: "A duck." }, { english_text: "It swims." }]);
  assert.equal(item.icon, "duck");
  assert.deepEqual(item.audio.map((clip) => clip.text), ["A duck.", "It swims."]);
  assert.ok(item.audio.every((clip) => clip.style === "story_en"));
});

test("resume uses server calendar days, mode changes and completion, while books persist", () => {
  const saved = {
    studio: "math", title_zh: "数学闯关屋", subtitle_zh: "进行中", updated_at: "2026-12-12T23:58:00+08:00",
    cursor: { step_idx: 1, total_steps: 4, completed: false },
  };
  const today = new Date("2026-12-12T15:59Z");
  const tomorrow = new Date("2026-12-12T16:00Z");
  const describe = (resume, now = today) => describeResume(resume, saved.title_zh, now);
  assert.deepEqual(describe(saved).position, { current: 2, total: 4 });
  assert.equal(describe(saved).action, "接着玩");
  assert.equal(describe(saved, tomorrow).action, "开始新一组");
  assert.equal(describeResume(saved, "客厅数学卡", today).action, "开始新一组");
  assert.equal(describe({ ...saved, cursor: { completed: true } }).action, "开始新一组");
  const done = { ...saved, subtitle_zh: "已完成一组（4/4）· 点进再来一组", cursor: { completed: true } };
  assert.equal(describe(done).detail, "已完成一组（4/4）");
  assert.equal(describe({ ...done, subtitle_zh: "已玩 2/3 张 · 跳过 1 张" }).detail, "已玩 2/3 张 · 跳过 1 张");
  const book = { ...saved, studio: "storybook", cursor: { page_idx: 1, total_pages: 2 } };
  assert.equal(describe(book, tomorrow).action, "接着读");
  assert.equal(describe({ ...book, studio: "bedtime_nest" }, tomorrow).action, "接着听");
  assert.equal(describe({ ...book, cursor: { page_idx: -1, total_pages: 3 } }).position, null);
  assert.equal(describe({ ...book, cursor: { page_idx: 3, total_pages: 3 } }).position, null);
});

test("introductory studios only advertise activities available at that stage", () => {
  const entry = buildStudioCatalog({ mode: "explorer", math_stage: "M0", english_stage: "E0" });
  assert.doesNotMatch(entry.math.subtitle, /凑十|波波/);
  assert.doesNotMatch(entry.english.voiceLabel, /拼读/);
  assert.match(buildStudioCatalog({ mode: "explorer", english_stage: "E2" }).english.subtitle, /拼读/);
});

test("gentle eye-care wind-down, age-calibrated limits, and real-world Feynman transfer prompts", () => {
  assert.equal(recommendEyeCareSeconds(3.5), 900);
  assert.equal(recommendEyeCareSeconds(6.0), 1200);
  assert.equal(recommendEyeCareSeconds(8.0), 1800);

  assert.equal(isWindDownGate(null), false);
  assert.equal(isWindDownGate({ locked: false, elapsed_seconds: 100, effective_limit_seconds: 0, remaining_seconds: 0, message: "" }), false);
  assert.equal(isWindDownGate({ locked: false, elapsed_seconds: 600, effective_limit_seconds: 900, remaining_seconds: 300, message: "" }), false);
  assert.equal(isWindDownGate({ locked: false, elapsed_seconds: 800, effective_limit_seconds: 900, remaining_seconds: 100, message: "" }), true);
  assert.equal(isWindDownGate({ locked: true, elapsed_seconds: 900, effective_limit_seconds: 900, remaining_seconds: 0, message: "" }), false);

  const enTip = buildRealWorldTransferTip([english]);
  assert.match(enTip.promptZh, /cat/);

  const bondStep = {
    step_id: "b1",
    completed: true,
    outcome: "correct",
    math_problem: { visual_spec: { kind: "number_bond", whole: 8 } },
  };
  assert.match(buildRealWorldTransferTip([bondStep]).promptZh, /8 块积木/);

  const robotStep = {
    step_id: "r1",
    completed: true,
    outcome: "correct",
    buggy_robot: { explain_fix_zh: "凑十" },
  };
  assert.match(buildRealWorldTransferTip([robotStep]).title, /费曼小老师/);
});

test("flash round progress completes after 5 unique solves and passes exclude params on next challenge", async (t) => {
  let round = [];
  for (let i = 1; i <= FLASH_ROUND_SIZE; i += 1) {
    assert.equal(isFlashRoundComplete(round), false);
    round = recordFlashSolved(round, {
      problemId: `p-${i}`,
      answer: String(i),
      iconKey: "apple",
      firstTry: i !== 3,
    });
  }
  // Duplicate submission for same problemId must not inflate count
  round = recordFlashSolved(round, { problemId: "p-5", answer: "5", iconKey: "apple", firstTry: false });
  assert.equal(round.length, FLASH_ROUND_SIZE);
  assert.equal(isFlashRoundComplete(round), true);

  const summary = summarizeFlashRound(round, 1);
  assert.equal(summary.firstTryCount, 4);
  assert.equal(summary.totalCount, 5);
  assert.match(summary.headlineZh, /第 1 轮 5 题快闪/);

  const urls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    urls.push(url);
    return Response.json({});
  });
  await apiClient.getMathLabChallenge("sister", "flash", 1);
  await apiClient.getMathLabChallenge("sister", "flash", 1, { excludeAnswer: "4", excludeIcon: "apple" });
  assert.equal(urls[0], "/api/math-labs/sister/challenge?lab=flash&difficulty=1");
  assert.equal(
    urls[1],
    "/api/math-labs/sister/challenge?lab=flash&difficulty=1&exclude_answer=4&exclude_icon=apple",
  );
});

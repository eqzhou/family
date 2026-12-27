import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { presentAdventure, visibleResume, visibleReviews } from "../src/services/hubActivities.ts";
import { getSpeechEpoch, speakText, stopSpeaking } from "../src/speech/speechBridge.ts";

const WEB_ROOT = path.resolve(import.meta.dirname, "..");

const child = { id: "a", hidden_studios: ["math_lab"] };
const plan = {
  steps: [
    { target_studio: "math_lab", title_zh: "数一数", completed: true },
    { target_studio: "english", title_zh: "听英语", completed: false },
    { target_studio: "bedtime_nest", title_zh: "听故事", completed: false },
  ],
  bonus_stars: 3,
};

test("hub only resumes the current child's visible studios", () => {
  const resume = { child_id: "a", studio: "english", cursor: { tab: "listen" } };
  assert.equal(visibleResume(child, resume), resume);
  assert.equal(visibleResume(child, { ...resume, child_id: "b" }), null);
  assert.equal(visibleResume(child, { ...resume, studio: "math_lab" }), null);
  assert.equal(visibleResume(child, { ...resume, studio: "removed" }), null);
});

test("review buttons use the first visible item, respect fallbacks, and update recommended_track", () => {
  const queue = {
    child_id: "a",
    recommended_track: "english",
    math_due: [{ target_studio: "math_lab" }, { target_studio: "spatial_time" }],
    english_due: [{ target_studio: "removed" }],
  };
  const visible = visibleReviews({ id: "a", hidden_studios: ["math_lab", "english"] }, queue);
  assert.deepEqual(visible.math_due, [queue.math_due[1]]);
  assert.equal(visible.due_total, 1);
  assert.equal(visible.english_due_count, 0);
  assert.equal(visible.recommended_track, "math");
  assert.equal(visibleReviews({ id: "b" }, queue), null);
  assert.equal(visibleReviews({ id: "a", hidden_studios: ["math_lab", "spatial_time", "english"] }, queue), null);
});

test("adventure highlights unfinished steps and never promises unconfirmed stars", () => {
  const day = presentAdventure(plan, []);
  assert.equal(day.next, plan.steps[1]);
  assert.equal(day.done, 1);
  assert.doesNotMatch(day.speech, /数一数|星星/);
  const limited = presentAdventure(plan, ["english", "bedtime_nest"]);
  assert.equal(limited.steps.length, 1);
  assert.equal(limited.reward, "");
  assert.equal(limited.next, undefined);
  assert.match(presentAdventure({ ...plan, bonus_already_claimed: true }, []).reward, /3 颗/);
});

test("bedtime is calm even if other steps are unfinished or the story studio is hidden", () => {
  const night = { ...plan, is_bedtime_window: true };
  assert.deepEqual(presentAdventure(night, []).steps, [plan.steps[2]]);
  const quiet = presentAdventure(night, ["bedtime_nest"]);
  assert.deepEqual(quiet.steps, []);
  assert.doesNotMatch(quiet.speech, /英语|故事|星星/);
  assert.match(quiet.speech, /休息/);
});

test("speech epoch distinguishes playback failure from external interruption", async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("", { status: 503 });
  try {
    const beforeFail = getSpeechEpoch();
    const failPromise = speakText("测试语音失败", "zh-CN");
    const failEpoch = getSpeechEpoch();
    assert.equal(failEpoch, beforeFail + 1);
    const failOk = await failPromise;
    assert.equal(failOk, false);
    assert.equal(getSpeechEpoch(), failEpoch);

    const beforeStop = getSpeechEpoch();
    const stopPromise = speakText("测试语音被打断", "zh-CN");
    const stopEpoch = getSpeechEpoch();
    assert.equal(stopEpoch, beforeStop + 1);
    stopSpeaking();
    const stopOk = await stopPromise;
    assert.equal(stopOk, false);
    assert.notEqual(getSpeechEpoch(), stopEpoch);
  } finally {
    stopSpeaking();
    globalThis.fetch = origFetch;
  }
});

test("DailyAdventureCard preserves loaded plan on refresh error and hides checkmark in bedtime", () => {
  const card = fs.readFileSync(path.join(WEB_ROOT, "src/visualizers/DailyAdventureCard.tsx"), "utf8");
  assert.match(card, /const currentPlan = plan && plan\.child_id === childId \? plan : null;/);
  assert.match(card, /if \(!currentPlan\)/);
  assert.match(card, /step\.completed && !night/);
  assert.match(card, /getSpeechEpoch\(\) === epoch/);
});

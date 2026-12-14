import assert from "node:assert/strict";
import test from "node:test";
import { progressApi } from "../src/services/progressApi.ts";
import { apiClient } from "../src/services/apiClient.ts";
import { getCurrentUserId, setCurrentUserId } from "../src/services/userScope.ts";
import {
  buildTheaterReplayLines,
  extractResumedTheaterTarget,
  persistTheaterProgress,
  resolveTheaterTurnOutcome,
} from "../src/services/theaterResumeSync.ts";

const flush = () => new Promise((resolve) => setImmediate(resolve));

test("rapid page turns save in order, skip obsolete pages and isolate children", async (t) => {
  const calls = [];
  const pending = Promise.withResolvers();
  t.mock.method(progressApi, "upsertChildResume", async (child, studio, payload) => {
    calls.push([child, payload.cursor.page_idx]);
    if (calls.length === 1) await pending.promise;
  });
  const write = (child, page) => progressApi.upsertChildResumeSafe(child, "storybook", {
    cursor: { page_idx: page },
  });
  write("a", 1);
  write("a", 2);
  write("a", 3);
  write("b", 0);
  assert.deepEqual(calls, [["a", 1], ["b", 0]]);
  pending.resolve();
  await flush();
  assert.deepEqual(calls.at(-1), ["a", 3]);
  assert.equal(calls.length, 3);
});

test("a failed save releases the next write and queued pages never cross accounts", async (t) => {
  const prior = getCurrentUserId();
  t.after(() => setCurrentUserId(prior));
  t.mock.method(console, "warn", () => {});
  const calls = [];
  t.mock.method(progressApi, "upsertChildResume", async (_, __, payload) => {
    calls.push(payload.cursor.page_idx);
    throw new Error("offline");
  });
  const write = (page) => progressApi.upsertChildResumeSafe("a", "bedtime_nest", { cursor: { page_idx: page } });
  setCurrentUserId("first");
  write(1);
  write(2);
  await flush();
  write(3);
  write(4);
  setCurrentUserId("second");
  write(5);
  await flush();
  assert.deepEqual(calls, [1, 2, 3, 5]);
});

test("theater lobby can resume the exact act and props just saved, never a finale", (t) => {
  const save = t.mock.method(apiClient, "upsertChildResumeSafe", () => {});
  const scenario = { id: "rain", title_zh: "下雨了", acts: [{}, {}, {}] };
  const args = { scenario, actNumber: 2, phase: "stage", collectedProps: ["umbrella"], completedShowIds: [] };
  const cursor = persistTheaterProgress("a", args);
  assert.deepEqual(cursor, save.mock.calls[0].arguments[2].cursor);
  assert.deepEqual(extractResumedTheaterTarget([scenario], cursor), {
    scenario, actNumber: 2, collectedProps: ["umbrella"],
  });
  assert.equal(extractResumedTheaterTarget([scenario], { ...cursor, act_number: 2.8 }).actNumber, 2);
  assert.equal(extractResumedTheaterTarget([scenario], { ...cursor, phase: "finale" }), null);
});

test("act 3 completion stays on stage for closing reactions before curtain call and replay includes finale", () => {
  const scenario = {
    id: "fruit_shop",
    title_zh: "森林水果小店",
    host_name_zh: "猴子摊主",
    host_voice: "coral",
    co_star_name_zh: "兔兔顾客",
    co_star_voice: "marin",
    tts_style: "theater_lively",
    opening_line_en: "Welcome!",
    finale_line_en: "Thank you for visiting our fruit shop!",
    acts: [{ prompt_en: "What fruit?" }, { prompt_en: "How many?" }, { prompt_en: "Say bye!" }],
  };

  const act2 = resolveTheaterTurnOutcome(scenario, 2, false, {
    show_completed: false,
    next_act_number: 3,
    next_prompt_en: "Say bye!",
  });
  assert.equal(act2.isFinale, false);
  assert.equal(act2.stageClosing, false);
  assert.equal(act2.nextActNumber, 3);
  assert.equal(act2.persistPhase, "stage");

  const act3 = resolveTheaterTurnOutcome(scenario, 3, false, {
    show_completed: true,
    next_act_number: 3,
    next_prompt_en: "",
  });
  assert.equal(act3.isFinale, true);
  assert.equal(act3.stageClosing, true);
  assert.equal(act3.persistPhase, "finale");
  assert.equal(act3.promptOverride, "Thank you for visiting our fruit shop!");

  const encore = resolveTheaterTurnOutcome(scenario, 3, true, {
    show_completed: true,
    next_act_number: 4,
    next_prompt_en: "More fun?",
  });
  assert.equal(encore.isFinale, false);
  assert.equal(encore.stageClosing, false);

  const lines = buildTheaterReplayLines(scenario, [{
    actNumber: 3,
    childText: "Goodbye!",
    aiReply: {
      reply_en: "Bravo!",
      recast_sentence_en: "Goodbye, Momo!",
      co_star_line_en: "Bye bye!",
      praise_zh: "棒极了",
      stage_action_zh: "鞠躬",
      stage_prop_icon: "apple",
      host_emotion: "proud",
      next_prompt_en: "",
      next_act_number: 3,
      show_completed: true,
    },
  }], "弟弟");
  assert.equal(lines.at(-1)?.textEn, "Thank you for visiting our fruit shop!");
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { buildReadAloudPlan, countMissingPages, DEFAULT_PARTIAL_REASON, describePartialReason, nextSpeechMode, nextSpeechSpeed, sanitizeRepaintInstruction, speechSpeedValue } from "../src/services/storybookUi.ts";
import { nextWorksheetSeed } from "../src/services/printableState.ts";

test("partial books expose the upstream reason and count precisely the missing images", () => {
  const book = { status: "partial", partial_reason: "  今日 AI 生图额度已达上限  ", pages: [{ image_url: "a.png" }, { image_url: null }, { image_url: null }] };
  assert.equal(countMissingPages(book), 2);
  assert.equal(countMissingPages(null), 0);
  assert.equal(describePartialReason(book), "今日 AI 生图额度已达上限");
  assert.equal(describePartialReason({ ...book, partial_reason: "" }), DEFAULT_PARTIAL_REASON);
  assert.equal(describePartialReason({ ...book, status: "ready" }), "");
  assert.equal(describePartialReason({ ...book, status: "illustrating" }), "");
});

test("narration plans honor bilingual, Chinese-only and English-only with no empty utterances", () => {
  const plan = buildReadAloudPlan("Hello!", "你好！", "bilingual");
  assert.deepEqual(plan.map((part) => part.lang), ["en-US", "zh-CN"]);
  assert.equal(buildReadAloudPlan("Hello!", "你好！", "zh")[0].text, "你好！");
  assert.equal(buildReadAloudPlan("Hello!", "你好！", "en")[0].text, "Hello!");
  assert.deepEqual(buildReadAloudPlan(" ", "", "bilingual"), []);
  assert.equal(buildReadAloudPlan("", "你好", "bilingual").length, 1);
  assert.equal(nextSpeechMode(nextSpeechMode(nextSpeechMode("bilingual"))), "bilingual");
  assert.equal(nextSpeechSpeed(nextSpeechSpeed("relaxed")), "relaxed");
  assert.ok(speechSpeedValue("relaxed") < speechSpeedValue("standard"));
});

test("repaint instructions are optional, trimmed and bounded by the frozen contract", () => {
  assert.equal(sanitizeRepaintInstruction("  把小恐龙涂成天蓝色  "), "把小恐龙涂成天蓝色");
  assert.equal(sanitizeRepaintInstruction("  "), "");
  assert.equal(sanitizeRepaintInstruction("画".repeat(301)).length, 300);
});

test("worksheet reseeding always changes the seed and stays in the accepted integer range", () => {
  assert.equal(nextWorksheetSeed(739960), 739961);
  assert.equal(nextWorksheetSeed(0), 1);
  assert.equal(nextWorksheetSeed(2147483647), 0);
  for (const invalid of [NaN, Infinity, -1, 3.5]) assert.equal(nextWorksheetSeed(invalid), 0);
});

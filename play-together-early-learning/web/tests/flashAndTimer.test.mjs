import assert from "node:assert/strict";
import test from "node:test";
import { secondsUntil } from "../src/services/countdown.ts";
import { flashQuestionNumber, isFirstLook } from "../src/visualizers/labs/flashRoundProgress.ts";

test("answer feedback stays on the solved card until the next card loads", () => {
  for (let n = 1; n <= 5; n++) {
    assert.equal(flashQuestionNumber(n - 1, false), n);
    assert.equal(flashQuestionNumber(n, true), n);
  }
  assert.equal(flashQuestionNumber(5, false), 5);
});

test("a manual replay or a missed answer excludes first-look recognition", () => {
  assert.equal(isFirstLook(0, false), true);
  assert.equal(isFirstLook(0, true), false);
  assert.equal(isFirstLook(1, false), false);
  assert.equal(isFirstLook(2, true), false);
});

test("countdowns account for missing timer ticks and expire at the deadline", () => {
  for (const duration of [20, 90]) {
    const start = 123456;
    const deadline = start + duration * 1000;
    assert.equal(secondsUntil(deadline, start), duration);
    assert.equal(secondsUntil(deadline, start + 15010), duration - 15);
    assert.equal(secondsUntil(deadline, deadline - 1), 1);
    assert.equal(secondsUntil(deadline, deadline), 0);
    assert.equal(secondsUntil(deadline, deadline + 60000), 0);
  }
});

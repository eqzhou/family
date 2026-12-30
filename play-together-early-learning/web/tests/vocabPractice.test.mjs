import assert from "node:assert/strict";
import test from "node:test";
import { setCurrentUserId } from "../src/services/userScope.ts";
import { saveVocabPractice } from "../src/services/vocabPractice.ts";
import { applyMasteryToVocabList } from "../src/services/vocabWallFilter.ts";

function result(skill_id = "cat", child_id = "a") {
  return {
    mastery: {
      child_id, skill_id, domain: "english", total_attempts: 2, listen_count: 3,
      level: 1, streak: 1, wrong_streak: 0, needs_review: false,
    },
  };
}

test("a late response cannot roll back mastery or drop earlier listens", () => {
  const card = { id: "cat", practiced_count: 4, mastery_level: 0 };
  const afterQuiz = applyMasteryToVocabList([card], "cat", result().mastery);
  assert.equal(afterQuiz[0].practiced_count, 5);
  assert.equal(afterQuiz[0].mastery_level, 1);
  const late = { ...result().mastery, level: 0, total_attempts: 1 };
  assert.deepEqual(applyMasteryToVocabList(afterQuiz, "cat", late, { practicedCount: 4 }), afterQuiz);
});

test("a correction waits for a mistake without blocking other words or children", async () => {
  const gate = Promise.withResolvers();
  const order = [];
  const first = saveVocabPractice("a", "cat", async () => {
    await gate.promise;
    order.push("miss");
    return result();
  });
  const second = saveVocabPractice("a", "cat", async () => {
    order.push("correction");
    return result();
  });
  await saveVocabPractice("a", "dog", async () => result("dog"));
  await saveVocabPractice("b", "cat", async () => result("cat", "b"));
  assert.deepEqual(order, []);
  gate.resolve();
  await Promise.all([first, second]);
  assert.deepEqual(order, ["miss", "correction"]);
});

test("failures release pending attempts and mismatched responses do not confirm a save", async () => {
  const first = saveVocabPractice("a", "cat", async () => { throw new Error("offline"); });
  const retry = saveVocabPractice("a", "cat", async () => result());
  await assert.rejects(first, /offline/);
  assert.deepEqual(await retry, result());
  await assert.rejects(saveVocabPractice("a", "cat", async () => result("dog")), /不匹配/);
  await assert.rejects(saveVocabPractice("a", "cat", async () => result("cat", "b")), /不匹配/);
});

test("switching accounts discards queued work and invalidates late confirmations", async () => {
  setCurrentUserId("parent-a");
  try {
    let sent = 0;
    const save = () => saveVocabPractice("a", "cat", async () => {
      sent++;
      return result();
    });
    const first = save();
    const next = save();
    setCurrentUserId("parent-b");
    await Promise.all([assert.rejects(first, /不匹配/), assert.rejects(next, /切换/)]);
    assert.equal(sent, 1);
  } finally {
    setCurrentUserId("");
  }
});

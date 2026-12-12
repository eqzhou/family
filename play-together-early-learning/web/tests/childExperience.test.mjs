import assert from "node:assert/strict";
import test from "node:test";
import { buildListenRound, TODDLER_PICTURES } from "../src/data/toddlerEnglishData.ts";
import { emptyBalance, reconcileBalance } from "../src/services/starBalance.ts";

test("listen rounds start with two choices, grow after two first tries and avoid the previous target", () => {
  for (const previous of TODDLER_PICTURES) {
    for (const streak of [0, 1, 2, 3, 0]) {
      const { choices, target } = buildListenRound(previous.id, streak);
      assert.notEqual(target.id, previous.id);
      assert.equal(choices.length, streak < 2 ? 2 : 3);
      assert.equal(new Set(choices.map((p) => p.iconKey)).size, choices.length);
      assert.equal(choices.filter((p) => p.id === target.id).length, 1);
      assert.ok(choices.every((p) => p.nameZh && p.cueEn.includes(p.word)));
    }
  }
});

test("out-of-order responses cannot erase earned stars or undo a redemption", () => {
  const earned = { total_earned: 8, available_stars: 8, today_earned: 2, total_spent: 0 };
  const spent = { ...earned, available_stars: 3, total_spent: 5 };
  assert.equal(reconcileBalance(emptyBalance, earned), earned);
  assert.equal(reconcileBalance(earned, emptyBalance), earned);
  assert.equal(reconcileBalance(earned, spent), spent);
  assert.equal(reconcileBalance(spent, earned), spent);
  assert.equal(reconcileBalance(spent, { ...spent, today_earned: 0 }).today_earned, 0);
});

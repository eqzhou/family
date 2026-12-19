import assert from "node:assert/strict";
import test from "node:test";

import {
  buildListenRound,
  RHYTHM_CHANTS,
  TODDLER_PICTURES,
  TODDLER_SCENE_PACKS,
} from "../src/data/toddlerEnglishData.ts";
import {
  BEGINNING_SOUND_ROUNDS,
  RHYME_ROUNDS,
} from "../src/data/phonicsCatalog.ts";
import {
  DIGRAPH_CARDS,
  ENDING_SOUND_ROUNDS,
  MAGIC_E_PAIRS,
  MIDDLE_VOWEL_ROUNDS,
  ODD_ONE_OUT_ROUNDS,
  SYLLABLE_CLAP_ROUNDS,
} from "../src/data/phonicsExtraData.ts";
import {
  CVC_WORD_FAMILIES,
  SIGHT_SENTENCE_MISSIONS,
  SIGHT_WORD_TILES,
} from "../src/data/wordFamiliesAndSight.ts";

test("toddler English has 5 themed scene packs referencing vocab IDs and zero Chinese retry spoilers", () => {
  assert.equal(TODDLER_SCENE_PACKS.length, 5);
  for (const pack of TODDLER_SCENE_PACKS) {
    const items = TODDLER_PICTURES.filter((p) => p.packId === pack.id);
    assert.ok(items.length >= 6 && items.length <= 8, `${pack.id} count=${items.length}`);
    for (const item of items) {
      assert.ok(item.wordId.length > 0);
      assert.ok(!/[\u4e00-\u9fff]/.test(item.gentleRetryEn), `Chinese leaked in ${item.gentleRetryEn}`);
    }
    const round = buildListenRound(undefined, 0, pack.id);
    assert.equal(round.target.packId, pack.id);
    assert.ok(round.choices.every((c) => c.packId === pack.id));
  }
  assert.ok(RHYTHM_CHANTS.every((c) => c.beats >= 3 && c.bpm >= 60));
});

test("phonics lab 5-stage datasets meet W2B depth targets", () => {
  const totalEarRounds =
    RHYME_ROUNDS.length +
    BEGINNING_SOUND_ROUNDS.length +
    ENDING_SOUND_ROUNDS.length +
    MIDDLE_VOWEL_ROUNDS.length +
    SYLLABLE_CLAP_ROUNDS.length +
    ODD_ONE_OUT_ROUNDS.length;
  assert.ok(totalEarRounds >= 24, `ear rounds=${totalEarRounds}`);

  const allFamilyIds = new Set(CVC_WORD_FAMILIES.map((f) => f.id));
  for (const required of ["ig", "in", "it", "ug", "un", "up"]) {
    assert.ok(allFamilyIds.has(required), `missing family -${required}`);
  }
  const vowels = new Set(CVC_WORD_FAMILIES.map((f) => f.vowel));
  assert.deepEqual([...vowels].sort(), ["a", "e", "i", "o", "u"]);
  const totalCvcWords = CVC_WORD_FAMILIES.reduce((sum, f) => sum + f.members.length, 0);
  assert.ok(totalCvcWords >= 40, `cvc words=${totalCvcWords}`);

  assert.deepEqual(DIGRAPH_CARDS.map((d) => d.digraph), ["sh", "ch", "th", "ck"]);
  assert.ok(MAGIC_E_PAIRS.length >= 4);
  assert.ok(SIGHT_WORD_TILES.length >= 40);
  assert.ok(SIGHT_SENTENCE_MISSIONS.length >= 20);
});

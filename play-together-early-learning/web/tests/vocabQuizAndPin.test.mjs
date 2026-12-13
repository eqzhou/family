import assert from "node:assert/strict";
import test from "node:test";
import { buildStudioCatalog } from "../src/data/studioCatalog.ts";
import { STUDIO_CHOICES } from "../src/services/viewHistory.ts";
import { buildVocabQuizRound, heardTargetWord, isValidParentPinInput } from "../src/services/vocabQuiz.ts";

const sampleWords = [
  {
    id: "apple",
    word: "apple",
    category: "food",
    stage: "E0",
    icon_key: "apple",
    color_hex: "#EF4444",
    phonics_sound: "/a/ apple",
    cvc_letters: [],
    mastery_level: 0,
    practiced_count: 0,
  },
  {
    id: "milk",
    word: "milk",
    category: "food",
    stage: "E0",
    icon_key: "milk",
    color_hex: "#F3F4F6",
    phonics_sound: "/m/ milk",
    cvc_letters: [],
    mastery_level: 2,
    practiced_count: 4,
  },
  {
    id: "duck",
    word: "duck",
    category: "animal",
    stage: "E0",
    icon_key: "duck",
    color_hex: "#F59E0B",
    phonics_sound: "/d/ duck",
    cvc_letters: [],
    mastery_level: 2,
    practiced_count: 5,
  },
  {
    id: "cat",
    word: "cat",
    category: "animal",
    stage: "E0",
    icon_key: "cat",
    color_hex: "#F97316",
    phonics_sound: "/k/ cat",
    cvc_letters: ["c", "a", "t"],
    mastery_level: 1,
    practiced_count: 3,
  },
];

test("isValidParentPinInput accepts only 4-8 ASCII digits", () => {
  assert.equal(isValidParentPinInput("1234"), true);
  assert.equal(isValidParentPinInput(" 98765432 "), true);
  assert.equal(isValidParentPinInput("123"), false);
  assert.equal(isValidParentPinInput("123456789"), false);
  assert.equal(isValidParentPinInput("12a4"), false);
});

test("buildVocabQuizRound returns null for <2 words and adapts choices from 3 to 4 on streak", () => {
  assert.equal(buildVocabQuizRound([sampleWords[0]]), null);

  const round1 = buildVocabQuizRound(sampleWords, {
    firstTryStreak: 0,
    rng: () => 0.1,
  });
  assert.ok(round1);
  assert.equal(round1.target.id, "apple");
  assert.equal(round1.choices.length, 3);
  assert.ok(round1.choices.some((c) => c.id === "apple"));

  const round2 = buildVocabQuizRound(sampleWords, {
    previousTargetId: "apple",
    firstTryStreak: 2,
    rng: () => 0.9,
  });
  assert.ok(round2);
  assert.notEqual(round2.target.id, "apple");
  assert.equal(round2.choices.length, 4);
});

test("studioCatalog registers 14 studios including growth_album & family_moments and 72-word vocab subtitle", () => {
  const catalog = buildStudioCatalog({
    id: "ch_1",
    display_name: "姐姐",
    age_years: 6,
    mode: "explorer",
    avatar_emoji: "🌟",
    interests: [],
    math_stage: "M1",
    english_stage: "E1",
    daily_limit_seconds: 900,
  });
  assert.equal(STUDIO_CHOICES.length, 14);
  for (const id of STUDIO_CHOICES) {
    assert.ok(catalog[id], `missing catalog entry for ${id}`);
  }
  assert.match(catalog.vocab_wall.subtitle, /72 张水彩图卡/);
});

test("quiz keeps shared illustrations as targets but never presents two identical pictures", () => {
  const cat = sampleWords.find((item) => item.id === "cat");
  const kit = { ...cat, id: "kit", word: "kit" };
  assert.equal(buildVocabQuizRound([cat, kit]), null);
  for (const previousTargetId of ["cat", "kit"]) {
    const result = buildVocabQuizRound([cat, kit, sampleWords[0]], {
      previousTargetId, rng: () => 0.8, firstTryStreak: 2,
    });
    assert.equal(result.choices.length, 2);
    assert.notEqual(result.target.id, previousTargetId);
    assert.equal(new Set(result.choices.map((item) => item.icon_key)).size, 2);
  }
});

test("voice reading requires the actual target, not silence, a different word or a substring", () => {
  assert.equal(heardTargetWord(null, "cat"), false);
  assert.equal(heardTargetWord("   ", "cat"), false);
  assert.equal(heardTargetWord("hat!", "cat"), false);
  assert.equal(heardTargetWord("catch", "cat"), false);
  assert.equal(heardTargetWord("A CAT!", "cat"), true);
});

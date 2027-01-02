import assert from "node:assert/strict";
import test from "node:test";
import { buildStudioCatalog } from "../src/data/studioCatalog.ts";
import { STUDIO_CHOICES } from "../src/services/viewHistory.ts";
import { buildVocabQuizRound, heardTargetWord, isValidParentPinInput, listeningGroup, memoryWords, readingGroup, vocabPictureKey } from "../src/services/vocabQuiz.ts";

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

test("studioCatalog registers 15 studios including weekend_outing and 104-word vocab subtitle", () => {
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
  assert.equal(STUDIO_CHOICES.length, 15);
  for (const id of STUDIO_CHOICES) {
    assert.ok(catalog[id], `missing catalog entry for ${id}`);
  }
  assert.match(catalog.vocab_wall.subtitle, /104 张水彩图卡/);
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

test("listening stops at five, continues at the next word and never wraps in a group", () => {
  const words = Array.from({ length: 13 }, (_, i) => ({ id: String(i) }));
  const first = listeningGroup(words, null);
  const second = listeningGroup(words, first.followingId);
  const last = listeningGroup(words, second.followingId);
  assert.deepEqual([first.items.length, second.items.length, last.items.length], [5, 5, 3]);
  assert.deepEqual([...first.items, ...second.items, ...last.items], words);
  assert.equal(last.followingId, null);
  assert.equal(listeningGroup(words, "2").items[0].id, "2");
  assert.deepEqual(listeningGroup(words.slice(9), "2").items, words.slice(9));
  assert.deepEqual(listeningGroup([], null), { items: [], followingId: null });
});

test("the same visual identity is used for memory pairs and listening choices", () => {
  const star = { ...sampleWords[0], id: "star", icon_key: "star" };
  const eye = { ...star, id: "eye", badge_emoji: "👀" };
  const kit = { ...sampleWords[3], id: "kit", badge_emoji: "🐈" };
  const cards = [eye, star, kit, sampleWords[3]];
  assert.equal(vocabPictureKey(eye), "👀");
  assert.equal(vocabPictureKey({ ...eye, badge_emoji: "" }), "star");
  const memory = memoryWords(cards, 4, () => 0.5);
  assert.deepEqual(new Set(memory.map(vocabPictureKey)), new Set(["star", "👀", "cat"]));
  assert.equal(memory.length, 3);
  assert.equal(buildVocabQuizRound([eye, star]).choices.length, 2);
});

test("a listening set uses unseen targets first and still works with only two words", () => {
  const foundIds = ["cat", "milk", "duck"];
  const round = buildVocabQuizRound(sampleWords, { previousTargetId: "duck", foundIds });
  assert.equal(round.target.id, "apple");
  const small = buildVocabQuizRound(sampleWords.slice(0, 2), {
    previousTargetId: "milk", foundIds: ["milk", "apple"],
  });
  assert.equal(small.target.id, "apple");
});

test("speaking serves a short final group before reshuffling and avoids repeating the last card", () => {
  const pool = Array.from({ length: 8 }, (_, i) => ({ id: String(i) }));
  const first = readingGroup(pool, [], () => 0.99);
  const second = readingGroup(pool, first.seenIds, () => 0.99);
  assert.deepEqual([first.cards.length, second.cards.length], [5, 3]);
  assert.deepEqual(second.seenIds, pool.map(item => item.id));
  const next = readingGroup([...pool].reverse(), second.seenIds, () => 0.99);
  assert.notEqual(next.cards[0].id, second.cards.at(-1).id);
  assert.equal(new Set(next.seenIds).size, 5);
  assert.equal(next.seenIds.length, 5);
});

test("speaking handles a shrinking review list, one remaining card and an empty filter", () => {
  const last = sampleWords.at(-1);
  const seen = sampleWords.slice(0, 3).map(item => item.id);
  const group = readingGroup([sampleWords[0], last], seen);
  assert.deepEqual(group.cards, [last]);
  assert.deepEqual(readingGroup([last], group.seenIds).cards, [last]);
  assert.deepEqual(readingGroup([], seen), { cards: [], seenIds: [] });
});

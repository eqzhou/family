/**
 * Extended Science-of-Reading data for Slice W2B:
 * - Phonemic Ear modes: ending sound, middle short vowel, clap-the-syllables, odd-one-out
 * - Advanced Phonics Pack: Digraphs (sh/ch/th/ck) & Magic-E silent-e flips
 * - Extra Dolch sight words & tiered sentence missions
 */

import type { EarWordOption } from "./phonicsCatalog";

export interface EndingSoundRound {
  id: string;
  soundLabel: string;
  soundCueTts: string;
  anchor: EarWordOption;
  match: EarWordOption;
  distractors: EarWordOption[];
}

export interface MiddleVowelRound {
  id: string;
  vowel: "a" | "e" | "i" | "o" | "u";
  soundCueTts: string;
  anchor: EarWordOption;
  match: EarWordOption;
  distractors: EarWordOption[];
}

export interface SyllableRound {
  id: string;
  word: string;
  iconKey: string;
  syllables: 1 | 2 | 3;
  parts: string[];
}

export interface OddOneOutRound {
  id: string;
  ruleLabel: string;
  promptEn: string;
  rhymeItems: EarWordOption[];
  oddItem: EarWordOption;
}

export interface DigraphCard {
  digraph: "sh" | "ch" | "th" | "ck";
  soundCueTts: string;
  ipa: string;
  tipZh: string;
  examples: Array<{ word: string; iconKey: string; badgeEmoji?: string; sentence: string }>;
}

export interface MagicEPair {
  id: string;
  cvc: string;
  cvce: string;
  shortVowelTts: string;
  longVowelTts: string;
  iconKeyCvc: string;
  iconKeyCvce: string;
  badgeCvc?: string;
  badgeCvce?: string;
  tipZh: string;
}

export const ENDING_SOUND_ROUNDS: EndingSoundRound[] = [
  { id: "e-t", soundLabel: "/t/", soundCueTts: "tuh", anchor: { word: "cat", iconKey: "cat" }, match: { word: "hat", iconKey: "hat" }, distractors: [{ word: "dog", iconKey: "dog" }, { word: "sun", iconKey: "sun" }] },
  { id: "e-g", soundLabel: "/g/", soundCueTts: "guh", anchor: { word: "pig", iconKey: "pig" }, match: { word: "frog", iconKey: "frog" }, distractors: [{ word: "hen", iconKey: "hen" }, { word: "bus", iconKey: "bus" }] },
  { id: "e-n", soundLabel: "/n/", soundCueTts: "nnn", anchor: { word: "sun", iconKey: "sun" }, match: { word: "van", iconKey: "van" }, distractors: [{ word: "fox", iconKey: "fox" }, { word: "cup", iconKey: "cup" }] },
  { id: "e-p", soundLabel: "/p/", soundCueTts: "puh", anchor: { word: "cup", iconKey: "cup" }, match: { word: "clap", iconKey: "clap" }, distractors: [{ word: "red", iconKey: "color_red" }, { word: "dog", iconKey: "dog" }] },
  { id: "e-x", soundLabel: "/ks/", soundCueTts: "cks", anchor: { word: "fox", iconKey: "fox" }, match: { word: "six", iconKey: "num_6" }, distractors: [{ word: "duck", iconKey: "duck" }, { word: "star", iconKey: "star" }] },
  { id: "e-d", soundLabel: "/d/", soundCueTts: "duh", anchor: { word: "red", iconKey: "color_red" }, match: { word: "bird", iconKey: "bird" }, distractors: [{ word: "hat", iconKey: "hat" }, { word: "milk", iconKey: "milk" }] },
];

export const MIDDLE_VOWEL_ROUNDS: MiddleVowelRound[] = [
  { id: "v-a", vowel: "a", soundCueTts: "ah", anchor: { word: "cat", iconKey: "cat" }, match: { word: "van", iconKey: "van" }, distractors: [{ word: "pig", iconKey: "pig" }, { word: "sun", iconKey: "sun" }] },
  { id: "v-e", vowel: "e", soundCueTts: "eh", anchor: { word: "hen", iconKey: "hen" }, match: { word: "red", iconKey: "color_red" }, distractors: [{ word: "dog", iconKey: "dog" }, { word: "bug", iconKey: "bug" }] },
  { id: "v-i", vowel: "i", soundCueTts: "ih", anchor: { word: "pig", iconKey: "pig" }, match: { word: "six", iconKey: "num_6" }, distractors: [{ word: "hat", iconKey: "hat" }, { word: "fox", iconKey: "fox" }] },
  { id: "v-o", vowel: "o", soundCueTts: "aw", anchor: { word: "dog", iconKey: "dog" }, match: { word: "box", iconKey: "box" }, distractors: [{ word: "ten", iconKey: "num_10" }, { word: "cup", iconKey: "cup" }] },
  { id: "v-u", vowel: "u", soundCueTts: "uh", anchor: { word: "sun", iconKey: "sun" }, match: { word: "bus", iconKey: "bus" }, distractors: [{ word: "cat", iconKey: "cat" }, { word: "hen", iconKey: "hen" }] },
  { id: "v-a2", vowel: "a", soundCueTts: "ah", anchor: { word: "hat", iconKey: "hat" }, match: { word: "clap", iconKey: "clap" }, distractors: [{ word: "pig", iconKey: "pig" }, { word: "dog", iconKey: "dog" }] },
];

export const SYLLABLE_CLAP_ROUNDS: SyllableRound[] = [
  { id: "syl-cat", word: "cat", iconKey: "cat", syllables: 1, parts: ["cat"] },
  { id: "syl-sun", word: "sun", iconKey: "sun", syllables: 1, parts: ["sun"] },
  { id: "syl-apple", word: "apple", iconKey: "apple", syllables: 2, parts: ["ap", "ple"] },
  { id: "syl-rabbit", word: "rabbit", iconKey: "rabbit", syllables: 2, parts: ["rab", "bit"] },
  { id: "syl-banana", word: "banana", iconKey: "banana", syllables: 3, parts: ["ba", "na", "na"] },
  { id: "syl-dinosaur", word: "dinosaur", iconKey: "dino", syllables: 3, parts: ["di", "no", "saur"] },
  { id: "syl-umbrella", word: "umbrella", iconKey: "umbrella", syllables: 3, parts: ["um", "brel", "la"] },
  { id: "syl-zebra", word: "zebra", iconKey: "zebra", syllables: 2, parts: ["ze", "bra"] },
];

export const ODD_ONE_OUT_ROUNDS: OddOneOutRound[] = [
  { id: "odd-at", ruleLabel: "-at 家族", promptEn: "Which one does NOT rhyme?", rhymeItems: [{ word: "cat", iconKey: "cat" }, { word: "hat", iconKey: "hat" }], oddItem: { word: "dog", iconKey: "dog" } },
  { id: "odd-og", ruleLabel: "-og 家族", promptEn: "Which one sounds different at the end?", rhymeItems: [{ word: "dog", iconKey: "dog" }, { word: "frog", iconKey: "frog" }], oddItem: { word: "milk", iconKey: "milk" } },
  { id: "odd-en", ruleLabel: "-en 家族", promptEn: "Find the odd one out!", rhymeItems: [{ word: "hen", iconKey: "hen" }, { word: "ten", iconKey: "num_10" }], oddItem: { word: "bus", iconKey: "bus" } },
  { id: "odd-ox", ruleLabel: "-ox 家族", promptEn: "Which picture is not in the rhyme club?", rhymeItems: [{ word: "fox", iconKey: "fox" }, { word: "box", iconKey: "box" }], oddItem: { word: "star", iconKey: "star" } },
  { id: "odd-un", ruleLabel: "-un 家族", promptEn: "Listen closely! Which one does NOT rhyme?", rhymeItems: [{ word: "sun", iconKey: "sun" }, { word: "run", iconKey: "run" }], oddItem: { word: "pig", iconKey: "pig" } },
  { id: "odd-b", ruleLabel: "首音 /b/", promptEn: "Which one starts with a DIFFERENT sound?", rhymeItems: [{ word: "bear", iconKey: "bear" }, { word: "bus", iconKey: "bus" }], oddItem: { word: "fish", iconKey: "fish" } },
];

export const DIGRAPH_CARDS: DigraphCard[] = [
  {
    digraph: "sh", soundCueTts: "shhh", ipa: "/ʃ/", tipZh: "两个好朋友 s+h 牵手，嘘～轻声发 /ʃ/",
    examples: [
      { word: "fish", iconKey: "fish", badgeEmoji: "🐟", sentence: "A blue fish can swim!" },
      { word: "shoe", iconKey: "run", badgeEmoji: "👟", sentence: "Put on your red shoe!" },
      { word: "ship", iconKey: "van", badgeEmoji: "🚢", sentence: "Look at the big ship!" },
    ],
  },
  {
    digraph: "ch", soundCueTts: "chuh", ipa: "/tʃ/", tipZh: "火车开啦 c+h，一起发清脆 /tʃ/",
    examples: [
      { word: "chair", iconKey: "box", badgeEmoji: "🪑", sentence: "Sit on the little chair!" },
      { word: "chick", iconKey: "duck", badgeEmoji: "🐥", sentence: "A yellow chick says peep!" },
      { word: "chin", iconKey: "nose", badgeEmoji: "😊", sentence: "Touch your cute chin!" },
    ],
  },
  {
    digraph: "th", soundCueTts: "thh", ipa: "/θ/", tipZh: "舌尖轻轻伸出来 t+h，发 /θ/ 或 /ð/",
    examples: [
      { word: "three", iconKey: "num_3", badgeEmoji: "3️⃣", sentence: "Count one, two, three!" },
      { word: "bath", iconKey: "milk", badgeEmoji: "🛁", sentence: "Splish splash in the bath!" },
      { word: "mouth", iconKey: "mouth", badgeEmoji: "👄", sentence: "Open your mouth and smile!" },
    ],
  },
  {
    digraph: "ck", soundCueTts: "kuh", ipa: "/k/", tipZh: "短元音后面的好搭档 c+k，只发一次 /k/",
    examples: [
      { word: "duck", iconKey: "duck", badgeEmoji: "🦆", sentence: "Quack goes the yellow duck!" },
      { word: "sock", iconKey: "hat", badgeEmoji: "🧦", sentence: "I found one blue sock!" },
      { word: "clock", iconKey: "studio_clock", badgeEmoji: "⏰", sentence: "Tick-tock goes the clock!" },
    ],
  },
];

export const MAGIC_E_PAIRS: MagicEPair[] = [
  { id: "me-cap", cvc: "cap", cvce: "cape", shortVowelTts: "ah", longVowelTts: "ay", iconKeyCvc: "hat", iconKeyCvce: "queen", badgeCvc: "🧢", badgeCvce: "🦸", tipZh: "神奇 e 不发音，把短 a 变成字母音 /eɪ/！" },
  { id: "me-kit", cvc: "kit", cvce: "kite", shortVowelTts: "ih", longVowelTts: "eye", iconKeyCvc: "cat", iconKeyCvce: "kite", badgeCvc: "🧰", badgeCvce: "🪁", tipZh: "加上魔法 e，kit 摇身一变飞起风筝 kite！" },
  { id: "me-hop", cvc: "hop", cvce: "hope", shortVowelTts: "aw", longVowelTts: "oh", iconKeyCvc: "jump", iconKeyCvce: "star", badgeCvc: "🦘", badgeCvce: "✨", tipZh: "o 听到末尾魔法 e，大声喊出自己的名字 /oʊ/！" },
  { id: "me-cub", cvc: "cub", cvce: "cube", shortVowelTts: "uh", longVowelTts: "you", iconKeyCvc: "bear", iconKeyCvce: "box", badgeCvc: "🧸", badgeCvce: "🧊", tipZh: "小熊崽 cub 加个魔法 e，变成立方体 cube！" },
];

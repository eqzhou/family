/**
 * CVC Word Family slider data & 24 high-frequency Sight Words sentence builder bank.
 */

export interface WordFamilyMember {
  onset: string;
  word: string;
  iconKey: string;
  decodableSentence: string;
  rimeTtsOverride?: string;
}

export interface WordFamilyDef {
  id: string;
  rime: string;
  label?: string;
  rimeTts: string;
  colorBg: string;
  members: WordFamilyMember[];
}

export const CVC_WORD_FAMILIES: WordFamilyDef[] = [
  {
    id: "at",
    rime: "at",
    rimeTts: "at",
    colorBg: "#FFF5EE",
    members: [
      { onset: "c", word: "cat", iconKey: "cat", decodableSentence: "A red cat sat in a hat!" },
      { onset: "h", word: "hat", iconKey: "hat", decodableSentence: "Look! A big hat for my cat!" },
    ],
  },
  {
    id: "og",
    rime: "og",
    rimeTts: "ogg",
    colorBg: "#EBF7F0",
    members: [
      { onset: "d", word: "dog", iconKey: "dog", decodableSentence: "The happy dog can jog!" },
      { onset: "fr", word: "frog", iconKey: "frog", decodableSentence: "A green frog hops on a log!" },
    ],
  },
  {
    id: "un",
    rime: "un",
    rimeTts: "unn",
    colorBg: "#FEFCE8",
    members: [
      { onset: "s", word: "sun", iconKey: "sun", decodableSentence: "Look up! A big yellow sun!" },
      { onset: "r", word: "run", iconKey: "run", decodableSentence: "We can run in the warm sun!" },
    ],
  },
  {
    id: "en",
    rime: "en",
    rimeTts: "enn",
    colorBg: "#FFF7ED",
    members: [
      { onset: "h", word: "hen", iconKey: "hen", decodableSentence: "A little red hen has ten eggs!" },
      { onset: "t", word: "ten", iconKey: "num_10", decodableSentence: "Count to ten with the red hen!" },
    ],
  },
  {
    id: "ox",
    rime: "ox",
    rimeTts: "ocks",
    colorBg: "#FDF2F8",
    members: [
      { onset: "f", word: "fox", iconKey: "fox", decodableSentence: "A little fox is in the box!" },
      { onset: "b", word: "box", iconKey: "box", decodableSentence: "Open the big box for the fox!" },
    ],
  },
  {
    id: "short_u",
    rime: "u",
    label: "短元音 u 拼读",
    rimeTts: "uh",
    colorBg: "#EFF6FF",
    members: [
      {
        onset: "b",
        word: "bug",
        iconKey: "bug",
        rimeTtsOverride: "ugg",
        decodableSentence: "A tiny red bug is on a rug!",
      },
      {
        onset: "c",
        word: "cup",
        iconKey: "cup",
        rimeTtsOverride: "upp",
        decodableSentence: "A blue cup of warm milk!",
      },
      {
        onset: "b",
        word: "bus",
        iconKey: "bus",
        rimeTtsOverride: "uss",
        decodableSentence: "Beep beep! A big yellow bus!",
      },
    ],
  },
];

export interface SightWordTile {
  word: string;
  group: "starter" | "verb" | "describe" | "friend";
  iconKey?: string;
}

export const SIGHT_WORD_TILES: SightWordTile[] = [
  // Starter / Pronouns (5)
  { word: "I", group: "starter" },
  { word: "We", group: "starter" },
  { word: "You", group: "starter" },
  { word: "Look!", group: "starter" },
  { word: "My", group: "starter" },
  // High-frequency Verbs & Connectors (7)
  { word: "see", group: "verb" },
  { word: "like", group: "verb" },
  { word: "can", group: "verb" },
  { word: "is", group: "verb" },
  { word: "in", group: "verb" },
  { word: "on", group: "verb" },
  { word: "jump", group: "verb", iconKey: "jump" },
  // Articles, Sizes & Colors (6)
  { word: "a", group: "describe" },
  { word: "the", group: "describe" },
  { word: "big", group: "describe" },
  { word: "little", group: "describe" },
  { word: "red", group: "describe", iconKey: "color_red" },
  { word: "yellow", group: "describe", iconKey: "color_yellow" },
  // Picture Friends (6)
  { word: "cat", group: "friend", iconKey: "cat" },
  { word: "duck", group: "friend", iconKey: "duck" },
  { word: "dog", group: "friend", iconKey: "dog" },
  { word: "apple", group: "friend", iconKey: "apple" },
  { word: "hat", group: "friend", iconKey: "hat" },
  { word: "box", group: "friend", iconKey: "box" },
];

export interface SightSentenceMission {
  id: string;
  targetWords: string[];
  iconKey: string;
  hintZh: string;
}

export const SIGHT_SENTENCE_MISSIONS: SightSentenceMission[] = [
  {
    id: "m1",
    targetWords: ["I", "see", "a", "red", "apple"],
    iconKey: "apple",
    hintZh: "拼出：我看见一个红苹果",
  },
  {
    id: "m2",
    targetWords: ["I", "like", "the", "yellow", "duck"],
    iconKey: "duck",
    hintZh: "拼出：我喜欢这只小黄鸭",
  },
  {
    id: "m3",
    targetWords: ["Look!", "My", "cat", "is", "in", "the", "box"],
    iconKey: "cat",
    hintZh: "拼出：看！我的小猫在盒子里",
  },
  {
    id: "m4",
    targetWords: ["We", "see", "a", "big", "dog"],
    iconKey: "dog",
    hintZh: "拼出：我们看见一只大狗狗",
  },
  {
    id: "m5",
    targetWords: ["My", "little", "cat", "can", "jump"],
    iconKey: "jump",
    hintZh: "拼出：我的小猫会跳",
  },
  {
    id: "m6",
    targetWords: ["Look!", "A", "red", "hat", "is", "on", "the", "box"],
    iconKey: "hat",
    hintZh: "拼出：看！一顶红帽子在盒子上面",
  },
];

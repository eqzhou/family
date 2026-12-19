/**
 * Expanded CVC Word Families (all 5 short vowels a/e/i/o/u, 40+ words)
 * & 42 Dolch Pre-Primer/Primer Sight Words + 20 tiered listening sentence missions.
 */

export interface WordFamilyMember {
  onset: string;
  word: string;
  iconKey: string;
  badgeEmoji?: string;
  decodableSentence: string;
  rimeTtsOverride?: string;
}

export interface WordFamilyDef {
  id: string;
  vowel: "a" | "e" | "i" | "o" | "u";
  rime: string;
  label?: string;
  rimeTts: string;
  colorBg: string;
  members: WordFamilyMember[];
}

export const CVC_WORD_FAMILIES: WordFamilyDef[] = [
  // Short a
  {
    id: "at", vowel: "a", rime: "at", rimeTts: "at", colorBg: "#FFF5EE",
    members: [
      { onset: "c", word: "cat", iconKey: "cat", decodableSentence: "A red cat sat in a hat!" },
      { onset: "h", word: "hat", iconKey: "hat", decodableSentence: "Look! A big hat for my cat!" },
      { onset: "b", word: "bat", iconKey: "bird", badgeEmoji: "🦇", decodableSentence: "A little bat sat on a mat!" },
      { onset: "m", word: "mat", iconKey: "box", badgeEmoji: "🧺", decodableSentence: "My cat naps on the soft mat!" },
    ],
  },
  {
    id: "ap", vowel: "a", rime: "ap", rimeTts: "app", colorBg: "#FEF3C7",
    members: [
      { onset: "c", word: "cap", iconKey: "hat", badgeEmoji: "🧢", decodableSentence: "I wear a cool blue cap!" },
      { onset: "n", word: "nap", iconKey: "sleep", badgeEmoji: "😴", decodableSentence: "Time for a cozy little nap!" },
      { onset: "m", word: "map", iconKey: "star_blue", badgeEmoji: "🗺️", decodableSentence: "Look at my treasure map!" },
    ],
  },
  {
    id: "an", vowel: "a", rime: "an", rimeTts: "ann", colorBg: "#FFFBEB",
    members: [
      { onset: "v", word: "van", iconKey: "van", decodableSentence: "Dad drives a big green van!" },
      { onset: "p", word: "pan", iconKey: "cup", badgeEmoji: "🍳", decodableSentence: "An egg is in the pan!" },
      { onset: "f", word: "fan", iconKey: "sun", badgeEmoji: "🪭", decodableSentence: "I see a cool red fan!" },
    ],
  },
  // Short e
  {
    id: "en", vowel: "e", rime: "en", rimeTts: "enn", colorBg: "#FFF7ED",
    members: [
      { onset: "h", word: "hen", iconKey: "hen", decodableSentence: "A little red hen has ten eggs!" },
      { onset: "t", word: "ten", iconKey: "num_10", decodableSentence: "Count to ten with the red hen!" },
      { onset: "p", word: "pen", iconKey: "studio_palette", badgeEmoji: "🖊️", decodableSentence: "I draw with my blue pen!" },
    ],
  },
  {
    id: "ed", vowel: "e", rime: "ed", rimeTts: "edd", colorBg: "#FEF2F2",
    members: [
      { onset: "r", word: "red", iconKey: "color_red", decodableSentence: "I like the big red apple!" },
      { onset: "b", word: "bed", iconKey: "sleep", badgeEmoji: "🛏️", decodableSentence: "Jump into your warm bed!" },
      { onset: "f", word: "fed", iconKey: "apple", badgeEmoji: "🍽️", decodableSentence: "Mom fed the hungry pup!" },
    ],
  },
  // Short i (previously missing!)
  {
    id: "ig", vowel: "i", rime: "ig", rimeTts: "igg", colorBg: "#FDF2F8",
    members: [
      { onset: "p", word: "pig", iconKey: "pig", decodableSentence: "A pink pig does a happy jig!" },
      { onset: "b", word: "big", iconKey: "bear", badgeEmoji: "⬆️", decodableSentence: "I see a big brown bear!" },
      { onset: "w", word: "wig", iconKey: "queen", badgeEmoji: "👩‍🦰", decodableSentence: "The pig has a funny wig!" },
    ],
  },
  {
    id: "in", vowel: "i", rime: "in", rimeTts: "inn", colorBg: "#ECFEFF",
    members: [
      { onset: "p", word: "pin", iconKey: "star", badgeEmoji: "📌", decodableSentence: "A shiny pin is in the bin!" },
      { onset: "f", word: "fin", iconKey: "fish", badgeEmoji: "🐟", decodableSentence: "The fish moves its little fin!" },
      { onset: "b", word: "bin", iconKey: "box", badgeEmoji: "🗑️", decodableSentence: "Put the toys in the bin!" },
    ],
  },
  {
    id: "it", vowel: "i", rime: "it", rimeTts: "itt", colorBg: "#F0FDF4",
    members: [
      { onset: "k", word: "kit", iconKey: "cat", badgeEmoji: "🐈", decodableSentence: "The cute kit likes to sit!" },
      { onset: "s", word: "sit", iconKey: "hands", badgeEmoji: "🪑", decodableSentence: "Let's sit on the soft rug!" },
      { onset: "h", word: "hit", iconKey: "clap", badgeEmoji: "⚾", decodableSentence: "Hit the drum, tap tap!" },
    ],
  },
  // Short o
  {
    id: "og", vowel: "o", rime: "og", rimeTts: "ogg", colorBg: "#EBF7F0",
    members: [
      { onset: "d", word: "dog", iconKey: "dog", decodableSentence: "The happy dog can jog!" },
      { onset: "fr", word: "frog", iconKey: "frog", decodableSentence: "A green frog hops on a log!" },
      { onset: "l", word: "log", iconKey: "color_brown", badgeEmoji: "🪵", decodableSentence: "A frog sits on the brown log!" },
    ],
  },
  {
    id: "ox", vowel: "o", rime: "ox", rimeTts: "ocks", colorBg: "#FCE7F3",
    members: [
      { onset: "f", word: "fox", iconKey: "fox", decodableSentence: "A little fox is in the box!" },
      { onset: "b", word: "box", iconKey: "box", decodableSentence: "Open the big box for the fox!" },
    ],
  },
  {
    id: "op", vowel: "o", rime: "op", rimeTts: "opp", colorBg: "#F5F3FF",
    members: [
      { onset: "h", word: "hop", iconKey: "jump", badgeEmoji: "🦘", decodableSentence: "Hop like a happy frog!" },
      { onset: "m", word: "mop", iconKey: "hands", badgeEmoji: "🧹", decodableSentence: "We can mop the sunny floor!" },
      { onset: "t", word: "top", iconKey: "star", badgeEmoji: "🔝", decodableSentence: "Put the star right on top!" },
    ],
  },
  // Short u (properly split into true -ug / -un / -up families!)
  {
    id: "ug", vowel: "u", rime: "ug", rimeTts: "ugg", colorBg: "#EFF6FF",
    members: [
      { onset: "b", word: "bug", iconKey: "bug", decodableSentence: "A tiny red bug is on a rug!" },
      { onset: "m", word: "mug", iconKey: "cup", badgeEmoji: "☕", decodableSentence: "Mom sips from a warm mug!" },
      { onset: "h", word: "hug", iconKey: "bear", badgeEmoji: "🤗", decodableSentence: "Give your teddy bear a big hug!" },
    ],
  },
  {
    id: "un", vowel: "u", rime: "un", rimeTts: "unn", colorBg: "#FEFCE8",
    members: [
      { onset: "s", word: "sun", iconKey: "sun", decodableSentence: "Look up! A big yellow sun!" },
      { onset: "r", word: "run", iconKey: "run", decodableSentence: "We can run in the warm sun!" },
      { onset: "f", word: "fun", iconKey: "clap", badgeEmoji: "🎉", decodableSentence: "Playing in the park is fun!" },
    ],
  },
  {
    id: "up", vowel: "u", rime: "up", rimeTts: "upp", colorBg: "#E0F2FE",
    members: [
      { onset: "c", word: "cup", iconKey: "cup", badgeEmoji: "🥤", decodableSentence: "A blue cup of warm milk!" },
      { onset: "p", word: "pup", iconKey: "dog", badgeEmoji: "🐕", decodableSentence: "The playful pup runs up the hill!" },
      { onset: "u", word: "up", iconKey: "jump", badgeEmoji: "⬆️", rimeTtsOverride: "puh", decodableSentence: "Jump up, up, up to the sky!" },
    ],
  },
];

export interface SightWordTile {
  word: string;
  group: "starter" | "verb" | "describe" | "friend";
  iconKey?: string;
}

// 42 Dolch Pre-Primer / Primer Sight Words + Picture Friends
export const SIGHT_WORD_TILES: SightWordTile[] = [
  // Starters / Pronouns (9)
  { word: "I", group: "starter" }, { word: "We", group: "starter" }, { word: "You", group: "starter" },
  { word: "Look!", group: "starter" }, { word: "My", group: "starter" }, { word: "He", group: "starter" },
  { word: "She", group: "starter" }, { word: "It", group: "starter" }, { word: "Here", group: "starter" },
  // Verbs & Connectors (14)
  { word: "see", group: "verb" }, { word: "like", group: "verb" }, { word: "can", group: "verb" },
  { word: "is", group: "verb" }, { word: "are", group: "verb" }, { word: "in", group: "verb" },
  { word: "on", group: "verb" }, { word: "to", group: "verb" }, { word: "go", group: "verb" },
  { word: "play", group: "verb" }, { word: "have", group: "verb" }, { word: "love", group: "verb" },
  { word: "jump", group: "verb", iconKey: "jump" }, { word: "run", group: "verb", iconKey: "run" },
  // Articles, Sizes & Colors (10)
  { word: "a", group: "describe" }, { word: "the", group: "describe" }, { word: "big", group: "describe" },
  { word: "little", group: "describe" }, { word: "and", group: "describe" }, { word: "with", group: "describe" },
  { word: "red", group: "describe", iconKey: "color_red" }, { word: "blue", group: "describe", iconKey: "color_blue" },
  { word: "yellow", group: "describe", iconKey: "color_yellow" }, { word: "green", group: "describe", iconKey: "color_green" },
  // Picture Friends (9)
  { word: "cat", group: "friend", iconKey: "cat" }, { word: "duck", group: "friend", iconKey: "duck" },
  { word: "dog", group: "friend", iconKey: "dog" }, { word: "frog", group: "friend", iconKey: "frog" },
  { word: "bear", group: "friend", iconKey: "bear" }, { word: "apple", group: "friend", iconKey: "apple" },
  { word: "hat", group: "friend", iconKey: "hat" }, { word: "box", group: "friend", iconKey: "box" },
  { word: "sun", group: "friend", iconKey: "sun" },
];

export interface SightSentenceMission {
  id: string;
  tier: 1 | 2 | 3;
  targetWords: string[];
  iconKey: string;
  hintZh: string;
}

export const SIGHT_SENTENCE_MISSIONS: SightSentenceMission[] = [
  // Tier 1 (3-5 words)
  { id: "m1", tier: 1, targetWords: ["I", "see", "a", "red", "apple"], iconKey: "apple", hintZh: "入门：我看见一个红苹果" },
  { id: "m2", tier: 1, targetWords: ["I", "like", "the", "yellow", "duck"], iconKey: "duck", hintZh: "入门：我喜欢这只小黄鸭" },
  { id: "m4", tier: 1, targetWords: ["We", "see", "a", "big", "dog"], iconKey: "dog", hintZh: "入门：我们看见一只大狗狗" },
  { id: "m7", tier: 1, targetWords: ["I", "love", "my", "cat"], iconKey: "cat", hintZh: "入门：我爱我的小猫" },
  { id: "m8", tier: 1, targetWords: ["You", "can", "run"], iconKey: "run", hintZh: "入门：你可以跑起来" },
  { id: "m9", tier: 1, targetWords: ["It", "is", "a", "green", "frog"], iconKey: "frog", hintZh: "入门：它是一只绿青蛙" },
  { id: "m10", tier: 1, targetWords: ["Here", "is", "the", "sun"], iconKey: "sun", hintZh: "入门：太阳在这里" },
  // Tier 2 (5-6 words)
  { id: "m5", tier: 2, targetWords: ["My", "little", "cat", "can", "jump"], iconKey: "jump", hintZh: "进阶：我的小猫会跳" },
  { id: "m11", tier: 2, targetWords: ["We", "like", "to", "play", "with", "dog"], iconKey: "dog", hintZh: "进阶：我们喜欢和小狗玩" },
  { id: "m12", tier: 2, targetWords: ["She", "can", "see", "a", "blue", "hat"], iconKey: "hat", hintZh: "进阶：她看见一顶蓝帽子" },
  { id: "m13", tier: 2, targetWords: ["He", "is", "a", "big", "bear"], iconKey: "bear", hintZh: "进阶：它是一只大熊" },
  { id: "m14", tier: 2, targetWords: ["I", "have", "a", "little", "box"], iconKey: "box", hintZh: "进阶：我有一个小盒子" },
  { id: "m15", tier: 2, targetWords: ["Look!", "We", "can", "go", "and", "jump"], iconKey: "jump", hintZh: "进阶：看！我们一起跳吧" },
  { id: "m16", tier: 2, targetWords: ["My", "duck", "is", "in", "the", "box"], iconKey: "duck", hintZh: "进阶：我的小鸭在盒子里" },
  // Tier 3 (7-8 words)
  { id: "m3", tier: 3, targetWords: ["Look!", "My", "cat", "is", "in", "the", "box"], iconKey: "cat", hintZh: "挑战：看！我的小猫在盒子里" },
  { id: "m6", tier: 3, targetWords: ["Look!", "A", "red", "hat", "is", "on", "the", "box"], iconKey: "hat", hintZh: "挑战：看！一顶红帽子在盒子上" },
  { id: "m17", tier: 3, targetWords: ["I", "see", "a", "cat", "and", "a", "dog"], iconKey: "cat", hintZh: "挑战：我看见一只猫和一只狗" },
  { id: "m18", tier: 3, targetWords: ["We", "love", "the", "big", "yellow", "sun"], iconKey: "sun", hintZh: "挑战：我们爱大大的黄太阳" },
  { id: "m19", tier: 3, targetWords: ["Here", "are", "a", "frog", "and", "a", "duck"], iconKey: "frog", hintZh: "挑战：这里有青蛙和小鸭" },
  { id: "m20", tier: 3, targetWords: ["Look!", "My", "little", "bear", "can", "run", "with", "dog"], iconKey: "bear", hintZh: "挑战：看！我的小熊和小狗一起跑" },
];

/**
 * Science-of-Reading pure Phonics catalog:
 * - 26 pure Letter Sounds (zero blends/digraphs/r-controlled traps)
 * - Phoneme-oriented TTS cues so speech produces Letter SOUNDS, never Letter NAMES (see/ay/tee)
 * - Phonemic Awareness banks (Rhyming & Beginning Sounds) using 100% existing watercolor art
 */

export interface LetterPhonicsItem {
  letter: string;
  ipa: string;
  soundCueTts: string; // isolated phoneme for CVC blending
  chantTts: string; // rhythmic sound + anchor word
  anchorWord: string;
  iconKey: string;
  accentBg: string;
}

export const LETTER_PHONICS_26: LetterPhonicsItem[] = [
  { letter: "a", ipa: "/æ/", soundCueTts: "ah", chantTts: "ah, ah, apple!", anchorWord: "apple", iconKey: "apple", accentBg: "#FFF5EE" },
  { letter: "b", ipa: "/b/", soundCueTts: "buh", chantTts: "buh, buh, bear!", anchorWord: "bear", iconKey: "bear", accentBg: "#FEF6E0" },
  { letter: "c", ipa: "/k/", soundCueTts: "kuh", chantTts: "kuh, kuh, cat!", anchorWord: "cat", iconKey: "cat", accentBg: "#FFF8EB" },
  { letter: "d", ipa: "/d/", soundCueTts: "duh", chantTts: "duh, duh, duck!", anchorWord: "duck", iconKey: "duck", accentBg: "#FEFCE8" },
  { letter: "e", ipa: "/e/", soundCueTts: "eh", chantTts: "eh, eh, egg!", anchorWord: "egg", iconKey: "egg", accentBg: "#FFFBEB" },
  { letter: "f", ipa: "/f/", soundCueTts: "fff", chantTts: "fff, fff, fish!", anchorWord: "fish", iconKey: "fish", accentBg: "#EBF5FD" },
  { letter: "g", ipa: "/g/", soundCueTts: "guh", chantTts: "guh, guh, goat!", anchorWord: "goat", iconKey: "goat", accentBg: "#EBF7F0" },
  { letter: "h", ipa: "/h/", soundCueTts: "huh", chantTts: "huh, huh, hat!", anchorWord: "hat", iconKey: "hat", accentBg: "#F5F1FE" },
  { letter: "i", ipa: "/ɪ/", soundCueTts: "ih", chantTts: "ih, ih, igloo!", anchorWord: "igloo", iconKey: "igloo", accentBg: "#EFF7FD" },
  { letter: "j", ipa: "/dʒ/", soundCueTts: "juh", chantTts: "juh, juh, jump!", anchorWord: "jump", iconKey: "jump", accentBg: "#ECFDF5" },
  { letter: "k", ipa: "/k/", soundCueTts: "kuh", chantTts: "kuh, kuh, kite!", anchorWord: "kite", iconKey: "kite", accentBg: "#FFF5F7" },
  { letter: "l", ipa: "/l/", soundCueTts: "lll", chantTts: "lll, lll, lion!", anchorWord: "lion", iconKey: "lion", accentBg: "#FFF7ED" },
  { letter: "m", ipa: "/m/", soundCueTts: "mmm", chantTts: "mmm, mmm, milk!", anchorWord: "milk", iconKey: "milk", accentBg: "#EFF6FF" },
  { letter: "n", ipa: "/n/", soundCueTts: "nnn", chantTts: "nnn, nnn, nose!", anchorWord: "nose", iconKey: "nose", accentBg: "#FFF7ED" },
  { letter: "o", ipa: "/ɒ/", soundCueTts: "aw", chantTts: "aw, aw, octopus!", anchorWord: "octopus", iconKey: "octopus", accentBg: "#FFF1EC" },
  { letter: "p", ipa: "/p/", soundCueTts: "puh", chantTts: "puh, puh, pig!", anchorWord: "pig", iconKey: "pig", accentBg: "#FDF2F8" },
  { letter: "q", ipa: "/kw/", soundCueTts: "kwuh", chantTts: "kwuh, kwuh, queen!", anchorWord: "queen", iconKey: "queen", accentBg: "#F5F3FF" },
  { letter: "r", ipa: "/r/", soundCueTts: "rrr", chantTts: "rrr, rrr, rabbit!", anchorWord: "rabbit", iconKey: "rabbit", accentBg: "#FDF2F8" },
  { letter: "s", ipa: "/s/", soundCueTts: "sss", chantTts: "sss, sss, sun!", anchorWord: "sun", iconKey: "sun", accentBg: "#FEFCE8" },
  { letter: "t", ipa: "/t/", soundCueTts: "tuh", chantTts: "tuh, tuh, ten!", anchorWord: "ten", iconKey: "num_10", accentBg: "#ECFEFF" },
  { letter: "u", ipa: "/ʌ/", soundCueTts: "uh", chantTts: "uh, uh, umbrella!", anchorWord: "umbrella", iconKey: "umbrella", accentBg: "#FFF7ED" },
  { letter: "v", ipa: "/v/", soundCueTts: "vvv", chantTts: "vvv, vvv, van!", anchorWord: "van", iconKey: "van", accentBg: "#ECFDF5" },
  { letter: "w", ipa: "/w/", soundCueTts: "wuh", chantTts: "wuh, wuh, watermelon!", anchorWord: "watermelon", iconKey: "watermelon", accentBg: "#FFF1F2" },
  { letter: "x", ipa: "/ks/", soundCueTts: "cks", chantTts: "cks, cks, fox!", anchorWord: "fox", iconKey: "fox", accentBg: "#FFF7ED" },
  { letter: "y", ipa: "/j/", soundCueTts: "yuh", chantTts: "yuh, yuh, yellow!", anchorWord: "yellow", iconKey: "color_yellow", accentBg: "#FEFCE8" },
  { letter: "z", ipa: "/z/", soundCueTts: "zzz", chantTts: "zzz, zzz, zebra!", anchorWord: "zebra", iconKey: "zebra", accentBg: "#F5F5F4" },
];

const LETTER_BY_CHAR = new Map(LETTER_PHONICS_26.map((item) => [item.letter, item]));

export function getLetterPhonemeTts(ch: string): string {
  const found = LETTER_BY_CHAR.get(ch.trim().toLowerCase());
  return found ? found.soundCueTts : ch;
}

export interface EarWordOption {
  word: string;
  iconKey: string;
}

export interface RhymeRound {
  id: string;
  anchor: EarWordOption;
  match: EarWordOption;
  distractors: EarWordOption[];
  rhymeFamilyLabel: string;
}

export const RHYME_ROUNDS: RhymeRound[] = [
  {
    id: "r-cat-hat",
    anchor: { word: "cat", iconKey: "cat" },
    match: { word: "hat", iconKey: "hat" },
    distractors: [
      { word: "dog", iconKey: "dog" },
      { word: "bus", iconKey: "bus" },
    ],
    rhymeFamilyLabel: "-at",
  },
  {
    id: "r-dog-frog",
    anchor: { word: "dog", iconKey: "dog" },
    match: { word: "frog", iconKey: "frog" },
    distractors: [
      { word: "sun", iconKey: "sun" },
      { word: "cup", iconKey: "cup" },
    ],
    rhymeFamilyLabel: "-og",
  },
  {
    id: "r-sun-run",
    anchor: { word: "sun", iconKey: "sun" },
    match: { word: "run", iconKey: "run" },
    distractors: [
      { word: "pig", iconKey: "pig" },
      { word: "duck", iconKey: "duck" },
    ],
    rhymeFamilyLabel: "-un",
  },
  {
    id: "r-hen-ten",
    anchor: { word: "hen", iconKey: "hen" },
    match: { word: "ten", iconKey: "num_10" },
    distractors: [
      { word: "fish", iconKey: "fish" },
      { word: "box", iconKey: "box" },
    ],
    rhymeFamilyLabel: "-en",
  },
  {
    id: "r-fox-box",
    anchor: { word: "fox", iconKey: "fox" },
    match: { word: "box", iconKey: "box" },
    distractors: [
      { word: "cat", iconKey: "cat" },
      { word: "lion", iconKey: "lion" },
    ],
    rhymeFamilyLabel: "-ox",
  },
  {
    id: "r-car-star",
    anchor: { word: "car", iconKey: "car" },
    match: { word: "star", iconKey: "star" },
    distractors: [
      { word: "bear", iconKey: "bear" },
      { word: "milk", iconKey: "milk" },
    ],
    rhymeFamilyLabel: "-ar",
  },
];

export interface BeginningSoundRound {
  id: string;
  letter: string;
  soundCueTts: string;
  anchor: EarWordOption;
  match: EarWordOption;
  distractors: EarWordOption[];
}

export const BEGINNING_SOUND_ROUNDS: BeginningSoundRound[] = [
  {
    id: "b-s",
    letter: "s",
    soundCueTts: "sss",
    anchor: { word: "sun", iconKey: "sun" },
    match: { word: "star", iconKey: "star" },
    distractors: [
      { word: "dog", iconKey: "dog" },
      { word: "milk", iconKey: "milk" },
    ],
  },
  {
    id: "b-b",
    letter: "b",
    soundCueTts: "buh",
    anchor: { word: "bear", iconKey: "bear" },
    match: { word: "bus", iconKey: "bus" },
    distractors: [
      { word: "cat", iconKey: "cat" },
      { word: "fox", iconKey: "fox" },
    ],
  },
  {
    id: "b-d",
    letter: "d",
    soundCueTts: "duh",
    anchor: { word: "duck", iconKey: "duck" },
    match: { word: "dog", iconKey: "dog" },
    distractors: [
      { word: "pig", iconKey: "pig" },
      { word: "hat", iconKey: "hat" },
    ],
  },
  {
    id: "b-f",
    letter: "f",
    soundCueTts: "fff",
    anchor: { word: "fish", iconKey: "fish" },
    match: { word: "fox", iconKey: "fox" },
    distractors: [
      { word: "rabbit", iconKey: "rabbit" },
      { word: "apple", iconKey: "apple" },
    ],
  },
  {
    id: "b-c",
    letter: "c",
    soundCueTts: "kuh",
    anchor: { word: "cat", iconKey: "cat" },
    match: { word: "cup", iconKey: "cup" },
    distractors: [
      { word: "lion", iconKey: "lion" },
      { word: "zebra", iconKey: "zebra" },
    ],
  },
  {
    id: "b-r",
    letter: "r",
    soundCueTts: "rrr",
    anchor: { word: "rabbit", iconKey: "rabbit" },
    match: { word: "run", iconKey: "run" },
    distractors: [
      { word: "egg", iconKey: "egg" },
      { word: "van", iconKey: "van" },
    ],
  },
];

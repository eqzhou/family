import type { VocabWallItem } from "../types/learning";

export interface VocabQuizRound {
  target: VocabWallItem;
  choices: VocabWallItem[];
}

function pickRandom<T>(items: readonly T[], rng: () => number): T {
  const idx = Math.min(items.length - 1, Math.max(0, Math.floor(rng() * items.length)));
  return items[idx];
}

export function shuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function heardTargetWord(transcript: string | null, target: string): boolean {
  const words = transcript?.toLowerCase().match(/[a-z]+/g) ?? [];
  return words.some((word) => word === target.trim().toLowerCase());
}

export function isValidParentPinInput(raw: string): boolean {
  return /^[0-9]{4,8}$/.test(raw.trim());
}

/**
 * Build an adaptive flashcard listen-and-find round from the currently visible vocab pool.
 * Prioritizes unmastered words (mastery_level < 1) while avoiding immediate target repeats.
 */
export function buildVocabQuizRound(
  pool: readonly VocabWallItem[],
  options?: {
    previousTargetId?: string;
    foundIds?: readonly string[];
    firstTryStreak?: number;
    rng?: () => number;
  },
): VocabQuizRound | null {
  if (pool.length < 2) return null;
  const rng = options?.rng ?? Math.random;
  const prevId = options?.previousTargetId ?? "";
  const streak = options?.firstTryStreak ?? 0;

  const nonRepeatPool = pool.filter((w) => w.id !== prevId);
  const unseen = nonRepeatPool.filter(w => !options?.foundIds?.includes(w.id));
  const candidateTargets = unseen.length ? unseen : nonRepeatPool.length ? nonRepeatPool : pool;
  const unmastered = candidateTargets.filter((w) => w.mastery_level < 1);
  const targetPool = unmastered.length > 0 && rng() < 0.75 ? unmastered : candidateTargets;
  const target = pickRandom(targetPool, rng);

  const desiredChoices = Math.min(pool.length, streak >= 2 ? 4 : 3);
  const sameCatDistractors = shuffle(
    pool.filter((w) => w.id !== target.id && w.category === target.category),
    rng,
  );
  const otherDistractors = shuffle(
    pool.filter((w) => w.id !== target.id && w.category !== target.category),
    rng,
  );
  // Different words can use the same picture (e.g. cat and kit).
  const icons = new Set([vocabPictureKey(target)]);
  const distractors: VocabWallItem[] = [];
  for (const card of [...sameCatDistractors, ...otherDistractors]) {
    if (icons.has(vocabPictureKey(card))) continue;
    icons.add(vocabPictureKey(card));
    distractors.push(card);
    if (distractors.length === desiredChoices - 1) break;
  }
  if (!distractors.length) return null;
  const choices = shuffle([target, ...distractors], rng);
  return { target, choices };
}

// Some illustration anchors are only loosely related to the word (e.g. eye → star).
// Use the more specific pictogram consistently, including on unlabelled quiz cards.
const pictogramWords = new Set([
  "eye", "arm", "foot", "rain", "cloud", "wind", "snow", "rainbow", "happy", "sad",
  "sleepy", "excited", "shoe", "coat", "dress", "bed", "chair", "pen", "map", "log", "net", "sip",
]);

export function vocabPictureKey(item: VocabWallItem): string {
  return item.badge_emoji && pictogramWords.has(item.id) ? item.badge_emoji : item.icon_key;
}

export function memoryWords(pool: readonly VocabWallItem[], count: number, rng = Math.random) {
  const pictures = new Set<string>();
  return shuffle(pool, rng).filter(item => {
    const key = vocabPictureKey(item);
    if (pictures.has(key)) return false;
    pictures.add(key);
    return true;
  }).slice(0, count);
}

export function listeningGroup(pool: readonly VocabWallItem[], nextId: string | null) {
  const start = Math.max(0, pool.findIndex(item => item.id === nextId));
  const items = pool.slice(start, start + 5);
  return { items, followingId: pool[start + items.length]?.id ?? null };
}

// Keep each round stable while practice saves change the live review filter.
// Finish the remaining cards before starting another pass through the pool.
export function readingGroup(
  pool: readonly VocabWallItem[],
  seenIds: readonly string[] = [],
  rng = Math.random,
) {
  const seen = new Set(seenIds);
  const unseen = pool.filter(item => !seen.has(item.id));
  const deck = shuffle(unseen.length ? unseen : pool, rng);
  if (deck.length > 1 && deck[0].id === seenIds.at(-1)) {
    [deck[0], deck[1]] = [deck[1], deck[0]];
  }
  const cards = deck.slice(0, 5);
  return {
    cards,
    seenIds: [...(unseen.length ? seenIds : []), ...cards.map(item => item.id)],
  };
}

import type { VocabWallItem } from "../types/learning";

export interface VocabQuizRound {
  target: VocabWallItem;
  choices: VocabWallItem[];
}

function pickRandom<T>(items: readonly T[], rng: () => number): T {
  const idx = Math.min(items.length - 1, Math.max(0, Math.floor(rng() * items.length)));
  return items[idx];
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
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
    firstTryStreak?: number;
    rng?: () => number;
  },
): VocabQuizRound | null {
  if (pool.length < 2) return null;
  const rng = options?.rng ?? Math.random;
  const prevId = options?.previousTargetId ?? "";
  const streak = options?.firstTryStreak ?? 0;

  const nonRepeatPool = pool.filter((w) => w.id !== prevId);
  const candidateTargets = nonRepeatPool.length > 0 ? nonRepeatPool : pool;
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
  const icons = new Set([target.icon_key]);
  const distractors: VocabWallItem[] = [];
  for (const card of [...sameCatDistractors, ...otherDistractors]) {
    if (icons.has(card.icon_key)) continue;
    icons.add(card.icon_key);
    distractors.push(card);
    if (distractors.length === desiredChoices - 1) break;
  }
  if (!distractors.length) return null;
  const choices = shuffle([target, ...distractors], rng);
  return { target, choices };
}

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
  const distractors = [...sameCatDistractors, ...otherDistractors].slice(0, desiredChoices - 1);
  const choices = shuffle([target, ...distractors], rng);
  return { target, choices };
}

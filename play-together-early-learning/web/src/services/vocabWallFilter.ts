import type { MasteryRecord, VocabWallItem } from "../types/learning";
import type { VocabStageFilter } from "../visualizers/VocabBrowseGrid";

export interface VocabFilterOptions {
  activeCat: string;
  activeStage: VocabStageFilter;
  onlyUnmastered: boolean;
  onlyDueReview: boolean;
  onlyCvc: boolean;
}

export function isVocabDueForReview(word: VocabWallItem): boolean {
  return Boolean(word.due_for_review || word.needs_review || (word.wrong_streak ?? 0) >= 2);
}

export function isCvcVocabWord(word: VocabWallItem): boolean {
  return word.cvc_letters.length === 3;
}

export function countDueVocabWords(words: readonly VocabWallItem[]): number {
  return words.filter(isVocabDueForReview).length;
}

export function filterVocabWords(
  words: readonly VocabWallItem[],
  opts: VocabFilterOptions,
): VocabWallItem[] {
  return words.filter((w) => {
    if (opts.activeCat !== "all" && w.category !== opts.activeCat) return false;
    if (opts.activeStage !== "ALL" && w.stage !== opts.activeStage) return false;
    if (opts.onlyUnmastered && w.mastery_level >= 1) return false;
    if (opts.onlyDueReview && !isVocabDueForReview(w)) return false;
    if (opts.onlyCvc && !isCvcVocabWord(w)) return false;
    return true;
  });
}

export function applyMasteryToVocabList(
  words: readonly VocabWallItem[],
  wordId: string,
  mastery: MasteryRecord,
  options?: { practicedCount?: number; wasDueCleared?: boolean },
): VocabWallItem[] {
  return words.map((w) => {
    if (w.id !== wordId) return w;
    const isNowDue =
      mastery.needs_review ||
      mastery.wrong_streak >= 2 ||
      (options?.wasDueCleared ? false : Boolean(w.due_for_review));
    return {
      ...w,
      mastery_level: mastery.level,
      streak: mastery.streak,
      wrong_streak: mastery.wrong_streak,
      needs_review: mastery.needs_review,
      due_for_review: isNowDue,
      practiced_count:
        options?.practicedCount !== undefined
          ? Math.max(options.practicedCount, w.practiced_count)
          : Math.max(w.practiced_count, mastery.total_attempts),
    };
  });
}

import type { MasteryRecord, VocabWallItem } from "../types/learning";

export const VOCAB_CATEGORIES: Array<{ id: string; label: string; icon: string }> = [
  { id: "all", label: "全部", icon: "star" },
  { id: "color", label: "颜色", icon: "color_red" },
  { id: "number", label: "数字", icon: "num_3" },
  { id: "animal", label: "动物", icon: "duck" },
  { id: "food", label: "食物", icon: "apple" },
  { id: "object", label: "事物", icon: "bus" },
  { id: "body", label: "身体", icon: "nose" },
  { id: "family", label: "家人", icon: "mom" },
  { id: "weather", label: "天气", icon: "umbrella" },
  { id: "feeling", label: "情绪", icon: "sun" },
  { id: "home", label: "居家服饰", icon: "studio_storybook" },
  { id: "action", label: "动作", icon: "jump" },
];

export const VOCAB_STAGES = ["ALL", "E0", "E1", "E2", "E3"] as const;
export type VocabStageFilter = (typeof VOCAB_STAGES)[number];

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
    const count = options?.practicedCount ?? mastery.total_attempts + (mastery.listen_count ?? 0);
    if (count < w.practiced_count) return w;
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
      practiced_count: count,
    };
  });
}

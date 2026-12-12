export const FLASH_ROUND_SIZE = 5;

export interface FlashRoundItem {
  problemId: string;
  answer: string;
  iconKey: string;
  firstTry: boolean;
}

export interface FlashRoundSummary {
  totalCount: number;
  firstTryCount: number;
  completedRounds: number;
  headlineZh: string;
  encouragementZh: string;
  items: FlashRoundItem[];
}

export const FLASH_ROUND_DONE_VOICE_ZH =
  "这一轮五题快闪完成啦！让小眼睛眨一眨、望望窗外，再决定要不要继续玩吧。";

export function flashQuestionNumber(completed: number, solved: boolean): number {
  return Math.min(FLASH_ROUND_SIZE, Math.max(1, completed + (solved ? 0 : 1)));
}

export function isFirstLook(wrongCount: number, replayed: boolean): boolean {
  return wrongCount === 0 && !replayed;
}

export function recordFlashSolved(
  current: readonly FlashRoundItem[],
  item: FlashRoundItem,
  roundSize: number = FLASH_ROUND_SIZE,
): FlashRoundItem[] {
  if (current.some((existing) => existing.problemId === item.problemId)) {
    return [...current];
  }
  return [...current, item].slice(0, Math.max(1, roundSize));
}

export function isFlashRoundComplete(
  current: readonly FlashRoundItem[],
  roundSize: number = FLASH_ROUND_SIZE,
): boolean {
  return current.length >= Math.max(1, roundSize);
}

export function summarizeFlashRound(
  items: readonly FlashRoundItem[],
  completedRoundsAfterThis: number,
): FlashRoundSummary {
  const totalCount = items.length;
  const firstTryCount = items.filter((item) => item.firstTry).length;
  const headlineZh = `第 ${Math.max(1, completedRoundsAfterThis)} 轮 ${totalCount} 题快闪完成啦！`;
  const encouragementZh =
    firstTryCount === totalCount && totalCount > 0
      ? `整轮 ${totalCount} 题全都一次看准，眼睛像小鹰一样敏锐！`
      : firstTryCount > 0
        ? `有 ${firstTryCount} 题一眼就看准，没看清的也有认真再闪再数，真稳！`
        : "多看几次，慢慢数，你把这一轮都完成了！";

  return {
    totalCount,
    firstTryCount,
    completedRounds: completedRoundsAfterThis,
    headlineZh,
    encouragementZh,
    items: [...items],
  };
}

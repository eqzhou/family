import type { MasteryRecord } from "../types/learning";
import { getCurrentUserId } from "./userScope.ts";

export interface PracticeResult {
  mastery: MasteryRecord;
  practiced_count?: number;
}

// Every attempt matters. Only writes for the same learner and word must wait.
const pending = new Map<string, Promise<void>>();

export function saveVocabPractice(
  childId: string,
  wordId: string,
  write: () => Promise<PracticeResult>,
): Promise<PracticeResult> {
  const user = getCurrentUserId();
  const key = JSON.stringify([user, childId, wordId]);
  const previous = pending.get(key);
  const save = async () => {
    if (user !== getCurrentUserId()) throw new Error("账号已切换");
    const result = await write();
    const { mastery } = result;
    if (user !== getCurrentUserId() || mastery.child_id !== childId ||
        mastery.domain !== "english" || mastery.skill_id !== wordId) {
      throw new Error("单词练习记录与当前档案不匹配");
    }
    return result;
  };
  const result = previous ? previous.then(save) : save();
  const release = () => {
    if (pending.get(key) === tail) pending.delete(key);
  };
  // Pass errors to the caller, while releasing subsequent attempts even after a failure.
  const tail = result.then(release, release);
  pending.set(key, tail);
  return result;
}

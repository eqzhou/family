import type { ReviewDueReason, ReviewItem, ReviewQueueSummary } from "../types/api";
import { formatLearningDuration, formatReportDate } from "./historyTrend.ts";

export interface WeekDeltaBadge {
  tone: "up" | "down" | "flat";
  text: string;
}

export function formatWeekRange(weekStart: string, weekEnd: string): string {
  return `${formatReportDate(weekStart)} – ${formatReportDate(weekEnd)}`;
}

export function describeWeekDelta(
  elapsedDeltaSeconds: number,
  prevWeekElapsedSeconds: number,
): WeekDeltaBadge {
  if (prevWeekElapsedSeconds <= 0 && elapsedDeltaSeconds <= 0) {
    return { tone: "flat", text: "本周新起步" };
  }
  if (prevWeekElapsedSeconds <= 0 && elapsedDeltaSeconds > 0) {
    return { tone: "up", text: "本周新开启学习" };
  }
  if (Math.abs(elapsedDeltaSeconds) < 60) {
    return { tone: "flat", text: "与上周基本持平" };
  }
  if (elapsedDeltaSeconds > 0) {
    return { tone: "up", text: `较上周 +${formatLearningDuration(elapsedDeltaSeconds)}` };
  }
  return { tone: "down", text: `较上周 -${formatLearningDuration(Math.abs(elapsedDeltaSeconds))}` };
}

export function buildReviewDueLookup(
  queue: ReviewQueueSummary | null | undefined,
): Map<string, ReviewItem> {
  const map = new Map<string, ReviewItem>();
  if (!queue) return map;
  for (const item of [...queue.math_due, ...queue.english_due]) {
    map.set(`${item.domain}:${item.skill_id}`, item);
  }
  return map;
}

export function reviewReasonTag(reason: ReviewDueReason): string {
  if (reason === "struggled") return "重点巩固";
  if (reason === "overdue") return "到期复习";
  return "今日复习";
}

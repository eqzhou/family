import type { StudioChoice } from "../data/studioCatalog";
import type { ChildProfile, DailyPlanDTO, ResumeState, ReviewItem, ReviewQueueSummary } from "../types/api";
import { resolveReviewItemRoute } from "./reviewRouting.ts";
import { STUDIO_CHOICES } from "./viewHistory.ts";

type HubChild = Pick<ChildProfile, "id" | "hidden_studios">;

export function studioVisible(child: HubChild, studio: StudioChoice): boolean {
  return STUDIO_CHOICES.includes(studio) && !child.hidden_studios?.includes(studio);
}

export function bedtimeParticipant(children: readonly HubChild[], participantIds: readonly string[]) {
  return participantIds.find(id => children.some(child => child.id === id && studioVisible(child, "bedtime_nest")));
}

export function visibleResume(child: HubChild, resume?: ResumeState | null) {
  return resume?.child_id === child.id && studioVisible(child, resume.studio) ? resume : null;
}

export function firstChildWithStudio<T extends HubChild>(
  children: readonly T[],
  studio: StudioChoice,
): T | null {
  return children.find((child) => studioVisible(child, studio)) ?? null;
}

export function visibleReviews(child: HubChild, queue?: ReviewQueueSummary | null) {
  if (!queue || queue.child_id !== child.id) return null;
  const visible = (items: ReviewItem[], fallback: StudioChoice) =>
    items.filter(item => studioVisible(child, resolveReviewItemRoute(item, fallback).studio));
  const math = visible(queue.math_due, "math");
  const english = visible(queue.english_due, "english");
  if (!math.length && !english.length) return null;
  const recommended_track =
    !math.length ? "english" : !english.length ? "math" : queue.recommended_track;
  return {
    ...queue, math_due: math, english_due: english, math_due_count: math.length,
    english_due_count: english.length, due_total: math.length + english.length, recommended_track,
  };
}

export function presentAdventure(plan: DailyPlanDTO, hidden: readonly string[]) {
  const night = plan.is_bedtime_window;
  const steps = plan.steps.filter(step =>
    STUDIO_CHOICES.includes(step.target_studio as StudioChoice)
    && !hidden.includes(step.target_studio)
    && (!night || step.target_studio === "bedtime_nest"),
  );
  const done = steps.filter(step => step.completed).length;
  const next = steps.find(step => !step.completed);
  const earned = plan.bonus_awarded_now || plan.bonus_already_claimed;
  const reward = earned && plan.bonus_stars > 0 ? `${plan.bonus_stars} 颗星星已放进星罐` : "";
  const title = night ? "晚安时光" : next ? "今天的小探险" : "今天玩得真棒";
  const hint = night
    ? steps.length ? "听个故事，或者直接休息吧。" : "放下屏幕，安心休息吧。"
    : next ? "选一个喜欢的，慢慢来。" : "放下屏幕，和家人抱一抱吧。";
  const speech = night || !next
    ? `${title}。${hint}`
    : `今天可以玩${steps.filter(step => !step.completed).map(step => step.title_zh).join("，也可以玩")}。选一个喜欢的吧！`;
  return { steps, next, done, title, hint, speech, reward, night };
}

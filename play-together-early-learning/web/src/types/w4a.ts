import type { ChildStarSummary } from "./progress";

export type DailyPlanBucket = "math" | "english" | "whole_child";

export interface DailyPlanStep {
  step_id: string;
  slot_index: number;
  bucket: DailyPlanBucket;
  title_zh: string;
  subtitle_zh: string;
  reason_zh: string;
  estimated_minutes: number;
  icon_key: string;
  target_studio: string;
  target_tab?: string | null;
  completed: boolean;
  completed_via_zh: string;
}

export interface DailyPlanDTO {
  child_id: string;
  plan_date: string;
  is_bedtime_window: boolean;
  greeting_zh: string;
  completed_steps: number;
  total_steps: number;
  all_completed: boolean;
  micro_rounds_today: number;
  micro_rounds_by_source: Record<string, number>;
  bonus_stars: number;
  bonus_awarded_now: boolean;
  bonus_already_claimed: boolean;
  steps: DailyPlanStep[];
}

export type BadgeCategory = "stars" | "streak" | "math" | "english" | "creative" | "family";
export type StickerSceneId = "forest" | "ocean" | "sky";
export type StarJarSkinId = "honey" | "galaxy" | "rainbow" | "moon";

export interface BadgeStatus {
  id: string;
  title_zh: string;
  desc_zh: string;
  category: BadgeCategory;
  icon_key: string;
  accent_hex: string;
  unlocked: boolean;
  unlocked_at: string | null;
  progress: number;
  target: number;
}

export interface JarSkinStatus {
  id: StarJarSkinId;
  title_zh: string;
  desc_zh: string;
  unlock_hint_zh: string;
  accent_hex: string;
  unlocked: boolean;
  progress: number;
  target: number;
}

export interface StickerPlacement {
  id: string;
  badge_id: string;
  scene: StickerSceneId;
  x_pct: number;
  y_pct: number;
  scale: number;
  rotation: number;
}

export interface SaveStickerBoardReq {
  active_scene: StickerSceneId;
  active_jar_skin: StarJarSkinId;
  placements: StickerPlacement[];
}

export interface StickerAlbumDTO {
  child_id: string;
  badges: BadgeStatus[];
  jar_skins: JarSkinStatus[];
  unlocked_badge_count: number;
  total_badge_count: number;
  newly_unlocked_badge_ids: string[];
  active_scene: StickerSceneId;
  active_jar_skin: StarJarSkinId;
  placements: StickerPlacement[];
  updated_at: string;
}

export type CoPlayKind = "vocab" | "number";

export interface CoPlayTeacherCard {
  prompt_zh: string;
  english_word: string;
  phonics_sound: string;
  hint_zh: string;
  icon_key: string;
}

export interface CoPlayChoice {
  id: string;
  label: string;
  icon_key: string;
  color_hex: string;
  badge_emoji: string;
  count: number;
}

export interface CoPlayRoundDTO {
  round_id: string;
  teacher_id: string;
  learner_id: string;
  kind: CoPlayKind;
  challenge_key: string;
  teacher_card: CoPlayTeacherCard;
  choices: CoPlayChoice[];
}

export interface CoPlayAnswerResult {
  round_id: string;
  correct: boolean;
  duplicate: boolean;
  teacher_id: string;
  learner_id: string;
  teacher_delta: number;
  learner_delta: number;
  teacher_capped: boolean;
  learner_capped: boolean;
  teacher_summary: ChildStarSummary | null;
  learner_summary: ChildStarSummary | null;
}

export interface FamilySharedWish {
  id: string;
  title_zh: string;
  icon_key: string;
  target_stars: number;
  redeemed_count: number;
  is_active: boolean;
  ready_to_redeem: boolean;
  created_at: string;
  updated_at: string;
}

export interface SiblingContribution {
  child_id: string;
  display_name: string;
  avatar_emoji: string;
  available_stars: number;
  total_earned: number;
  today_earned: number;
}

export interface FamilyWishesBundle {
  wishes: FamilySharedWish[];
  total_available_stars: number;
  total_earned_stars: number;
  children_contributions: SiblingContribution[];
}

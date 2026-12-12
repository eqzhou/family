export type MilestoneCategory =
  | "first_time"
  | "quote"
  | "body_growth"
  | "outing"
  | "proud_moment";

export type TimelineEntryKind =
  | "milestone"
  | "artwork"
  | "storybook"
  | "skill_badge"
  | "wish_redeemed";

export interface GrowthMilestone {
  id: string;
  child_id: string;
  category: MilestoneCategory;
  title_zh: string;
  note_zh: string;
  happened_date: string;
  icon_key: string;
  height_cm: number | null;
  weight_kg: number | null;
  created_at: string;
}

export interface CreateMilestoneReq {
  category: MilestoneCategory;
  title_zh: string;
  note_zh?: string;
  happened_date?: string | null;
  icon_key?: string;
  height_cm?: number | null;
  weight_kg?: number | null;
}

export interface TimelineEntry {
  id: string;
  kind: TimelineEntryKind;
  occurred_date: string;
  sort_ts: string;
  title_zh: string;
  subtitle_zh: string;
  badge_zh: string;
  icon_key: string;
  image_url: string | null;
  spoken_text: string;
  spoken_lang: "zh-CN" | "en-US";
  milestone_id: string | null;
  book_id: string | null;
  height_cm: number | null;
  weight_kg: number | null;
}

export interface BodyGrowthSnapshot {
  latest_height_cm: number | null;
  latest_weight_kg: number | null;
  recorded_date: string | null;
}

export interface GrowthAlbumResponse {
  child_id: string;
  child_name: string;
  total_entries: number;
  milestone_count: number;
  artwork_count: number;
  storybook_count: number;
  mastered_skill_count: number;
  body_growth: BodyGrowthSnapshot;
  entries: TimelineEntry[];
}

export interface FamilyHabitItem {
  id: string;
  child_id: string;
  title_zh: string;
  subtitle_zh: string;
  icon_key: string;
  reward_stars: number;
  checked_today: boolean;
  today_note_zh: string;
}

export interface CreateHabitReq {
  title_zh: string;
  subtitle_zh?: string;
  icon_key?: string;
  reward_stars?: number;
}

export interface DailyCompanionCell {
  date_iso: string;
  weekday_zh: string;
  checked_count: number;
  active: boolean;
}

export interface FamilyMomentsOverview {
  child_id: string;
  child_name: string;
  today_iso: string;
  today_checked_count: number;
  total_habits: number;
  streak_days: number;
  week_checkins_total: number;
  week_calendar: DailyCompanionCell[];
  habits: FamilyHabitItem[];
}

export interface CheckinHabitResult {
  checked: boolean;
  already_checked: boolean;
  stars_earned: number;
  overview: FamilyMomentsOverview;
}

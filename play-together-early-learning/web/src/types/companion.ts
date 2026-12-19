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
  | "wish_redeemed"
  | "family_moment";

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
  media_urls?: string[];
  audio_url?: string;
  location_zh?: string;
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
  media_urls?: string[];
  audio_url?: string;
  location_zh?: string;
}

export interface UpdateMilestoneReq {
  category?: MilestoneCategory;
  title_zh?: string;
  note_zh?: string;
  happened_date?: string | null;
  icon_key?: string;
  height_cm?: number | null;
  weight_kg?: number | null;
  media_urls?: string[];
  audio_url?: string;
  location_zh?: string;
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
  sketch_url?: string | null;
  media_urls?: string[];
  audio_url?: string | null;
  location_zh?: string;
  child_age_label_zh?: string;
  companion_role?: string;
  mood_tag?: string;
  spoken_text: string;
  spoken_lang: "zh-CN" | "en-US";
  milestone_id: string | null;
  book_id: string | null;
  is_bedtime?: boolean;
  height_cm: number | null;
  weight_kg: number | null;
}

export interface BodyGrowthPoint {
  milestone_id: string;
  recorded_date: string;
  age_label_zh: string;
  height_cm: number | null;
  weight_kg: number | null;
  height_delta_cm: number | null;
  weight_delta_kg: number | null;
}

export interface BodyGrowthSnapshot {
  latest_height_cm: number | null;
  latest_weight_kg: number | null;
  recorded_date: string | null;
  has_reference_bands?: boolean;
  reference_band_note_zh?: string;
  history?: BodyGrowthPoint[];
}

export interface GrowthMonthGroup {
  month_key: string;
  label_zh: string;
  entry_count: number;
}

export interface GrowthAlbumResponse {
  child_id: string;
  child_name: string;
  birth_date?: string;
  total_entries: number;
  total_filtered_entries?: number;
  milestone_count: number;
  artwork_count: number;
  storybook_count: number;
  mastered_skill_count: number;
  family_moment_count?: number;
  offset?: number;
  limit?: number;
  has_more?: boolean;
  months?: GrowthMonthGroup[];
  body_growth: BodyGrowthSnapshot;
  entries: TimelineEntry[];
}

export type HabitCategory =
  | "companion"
  | "reading"
  | "outdoor"
  | "self_care"
  | "chore"
  | "sleep"
  | "social";
export type HabitTimeOfDay = "any" | "morning" | "after_school" | "bedtime";
export type HabitScheduleRule = "daily" | "weekdays" | "weekends" | "weekly_3" | "weekly_5";
export type CompanionRole = "family" | "mom" | "dad" | "grandparents";
export type MoodTag = "" | "happy" | "proud" | "calm" | "giggly" | "brave" | "cozy";

export interface HabitTemplateItem {
  id: string;
  age_band_zh: string;
  title_zh: string;
  subtitle_zh: string;
  icon_key: string;
  reward_stars: number;
  category: HabitCategory;
  time_of_day: HabitTimeOfDay;
  schedule_rule: HabitScheduleRule;
}

export interface FamilyHabitItem {
  id: string;
  child_id: string;
  title_zh: string;
  subtitle_zh: string;
  icon_key: string;
  reward_stars: number;
  category?: HabitCategory;
  time_of_day?: HabitTimeOfDay;
  schedule_rule?: HabitScheduleRule;
  is_active?: boolean;
  sort_order?: number;
  scheduled_today?: boolean;
  week_done_count?: number;
  week_target_count?: number;
  checked_today: boolean;
  today_note_zh: string;
  today_companion_role?: CompanionRole;
  today_photo_url?: string;
  today_mood_tag?: string;
  yesterday_checked?: boolean;
  yesterday_note_zh?: string;
  yesterday_companion_role?: CompanionRole;
  yesterday_photo_url?: string;
  yesterday_mood_tag?: string;
}

export interface CreateHabitReq {
  title_zh: string;
  subtitle_zh?: string;
  icon_key?: string;
  reward_stars?: number;
  category?: HabitCategory;
  time_of_day?: HabitTimeOfDay;
  schedule_rule?: HabitScheduleRule;
  sort_order?: number;
}

export interface UpdateHabitReq {
  title_zh?: string;
  subtitle_zh?: string;
  icon_key?: string;
  reward_stars?: number;
  category?: HabitCategory;
  time_of_day?: HabitTimeOfDay;
  schedule_rule?: HabitScheduleRule;
  sort_order?: number;
}

export interface CheckinHabitReqPayload {
  habit_id: string;
  note_zh?: string;
  clear_note?: boolean;
  checkin_date?: string | null;
  companion_role?: CompanionRole;
  photo_url?: string | null;
  mood_tag?: MoodTag;
  sync_to_growth_album?: boolean;
}

export interface BatchCheckinTarget {
  child_id: string;
  habit_id: string;
  photo_url?: string;
}

export interface BatchCheckinReq {
  targets: BatchCheckinTarget[];
  note_zh?: string;
  companion_role?: CompanionRole;
  mood_tag?: MoodTag;
  checkin_date?: string | null;
  sync_to_growth_album?: boolean;
}

export interface BatchCheckinResult {
  items: Array<{
    child_id: string;
    habit_id: string;
    already_checked: boolean;
    stars_earned: number;
  }>;
  total_stars_earned: number;
}

export interface DailyCompanionCell {
  date_iso: string;
  weekday_zh: string;
  checked_count: number;
  active: boolean;
}

export interface FamilyBadgeItem {
  days: number;
  title_zh: string;
  unlocked: boolean;
  progress: number;
}

export interface FamilyWeeklyGoal {
  week_start: string;
  week_end: string;
  target_checkins: number;
  current_checkins: number;
  completed: boolean;
  child_contributions: Record<string, number>;
}

export interface FamilyHistoryEntry {
  id: string;
  habit_id: string;
  habit_title_zh: string;
  icon_key: string;
  category: string;
  checkin_date: string;
  note_zh: string;
  companion_role: CompanionRole;
  photo_url: string;
  mood_tag: string;
  stars_awarded: number;
  created_at: string;
}

export interface FamilyHistoryDaySummary {
  date_iso: string;
  checked_count: number;
  has_photo: boolean;
}

export interface FamilyHistoryResponse {
  child_id: string;
  month: string;
  total_checkins: number;
  days: FamilyHistoryDaySummary[];
  entries: FamilyHistoryEntry[];
}

export interface FamilyMomentsOverview {
  child_id: string;
  child_name: string;
  today_iso: string;
  yesterday_iso?: string;
  today_checked_count: number;
  total_habits: number;
  streak_days: number;
  week_checkins_total: number;
  week_calendar: DailyCompanionCell[];
  habits: FamilyHabitItem[];
  archived_habits?: FamilyHabitItem[];
  badges?: FamilyBadgeItem[];
  weekly_goal?: FamilyWeeklyGoal | null;
  habit_templates?: HabitTemplateItem[];
}

export interface CheckinHabitResult {
  checked: boolean;
  already_checked: boolean;
  stars_earned: number;
  overview: FamilyMomentsOverview;
}

export interface RevokeCheckinResult {
  revoked: boolean;
  already_revoked: boolean;
  stars_reverted: number;
  overview: FamilyMomentsOverview;
}

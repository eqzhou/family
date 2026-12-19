export type OutingSettingType = "indoor" | "outdoor" | "mixed";
export type OutingCategory = "water_play" | "park" | "museum" | "camping" | "custom";
export type OutingStatus = "planned" | "completed";
export type OutingGeneratedBy = "manual" | "ai" | "offline_fallback";
export type OutingTimelineKind = "travel" | "activity" | "meal" | "nap" | "buffer";

export interface PackingTemplateItem {
  id: string;
  label_zh: string;
  essential: boolean;
}

export interface PackingItem extends PackingTemplateItem {
  checked: boolean;
}

export interface OutingPackingTemplate {
  id: string;
  category: OutingCategory;
  title_zh: string;
  items: PackingTemplateItem[];
  is_builtin: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreatePackingTemplateReq {
  category: OutingCategory;
  title_zh: string;
  items: PackingTemplateItem[];
}

export interface UpdatePackingTemplateReq {
  category?: OutingCategory;
  title_zh?: string;
  items?: PackingTemplateItem[];
}

export interface OutingTimelineSlot {
  time_slot: string;
  title_zh: string;
  detail_zh: string;
  kind: OutingTimelineKind;
}

export interface WeatherPlanOption {
  title_zh: string;
  summary_zh: string;
  timeline: OutingTimelineSlot[];
}

export interface BingoTaskItem {
  id: string;
  task_zh: string;
  hint_zh: string;
  skill_tag: string;
  done: boolean;
}

export interface OutingPlace {
  id: string;
  name_zh: string;
  setting_type: OutingSettingType;
  rain_friendly: boolean;
  drive_minutes: number;
  stroller_friendly: boolean;
  nursing_room: boolean;
  min_age: number;
  max_age: number;
  reservation_tip_zh: string;
  visited_count: number;
  pitfall_notes_zh: string;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface CreateOutingPlaceReq {
  name_zh: string;
  setting_type: OutingSettingType;
  rain_friendly: boolean;
  drive_minutes: number;
  stroller_friendly: boolean;
  nursing_room: boolean;
  min_age: number;
  max_age: number;
  reservation_tip_zh: string;
  pitfall_notes_zh: string;
  tags: string[];
}

export type UpdateOutingPlaceReq = Partial<CreateOutingPlaceReq>;

export interface OutingPlan {
  id: string;
  title_zh: string;
  planned_date: string;
  place_id: string | null;
  place_name_zh: string;
  category: OutingCategory;
  participant_child_ids: string[];
  sunny_plan: WeatherPlanOption;
  rainy_plan: WeatherPlanOption;
  bingo_items: BingoTaskItem[];
  packing_items: PackingItem[];
  status: OutingStatus;
  generated_by: OutingGeneratedBy;
  review_rating: number | null;
  review_notes_zh: string;
  review_quote_zh: string;
  review_photos: string[];
  bedtime_memory_seed_zh: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateOutingPlanReq {
  title_zh: string;
  planned_date?: string;
  place_id?: string | null;
  place_name_zh?: string;
  category: OutingCategory;
  participant_child_ids: string[];
  template_id?: string | null;
  sunny_plan?: WeatherPlanOption;
  rainy_plan?: WeatherPlanOption;
  bingo_items?: BingoTaskItem[];
  packing_items?: PackingItem[];
}

export interface UpdateOutingPlanReq {
  title_zh?: string;
  planned_date?: string;
  place_id?: string | null;
  place_name_zh?: string;
  category?: OutingCategory;
  participant_child_ids?: string[];
  sunny_plan?: WeatherPlanOption;
  rainy_plan?: WeatherPlanOption;
  bingo_items?: BingoTaskItem[];
  packing_items?: PackingItem[];
}

export interface GenerateOutingPlanReq {
  title_zh?: string;
  planned_date?: string;
  place_id?: string | null;
  category: OutingCategory;
  participant_child_ids: string[];
  drive_limit_minutes?: number;
  needs_stroller?: boolean;
  notes_zh?: string;
  template_id?: string | null;
  save?: boolean;
}

export interface CompleteOutingPlanReq {
  review_rating: number;
  review_notes_zh: string;
  review_quote_zh: string;
  photo_urls: string[];
  participant_child_ids?: string[];
}

export interface OutingPlanCompleteResult {
  plan: OutingPlan;
  already_completed: boolean;
  stars_awarded_by_child: Record<string, number>;
  milestones_created: string[];
  habit_checkins_created: string[];
  bedtime_memory_seed_zh: string;
}

export interface OutingPlaceFilters {
  setting_type?: "" | OutingSettingType;
  rain_friendly?: boolean;
  max_drive?: number;
  stroller_friendly?: boolean;
  q?: string;
}

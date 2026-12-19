import type { StudioChoice } from "../data/studioCatalog";

export type ClientAwardSource =
  | "math_lab"
  | "phonics_lab"
  | "spatial_time"
  | "toddler_play"
  | "toddler_english"
  | "vocab_wall"
  | "storybook_read"
  | "bedtime_read";

export interface StarEvent {
  id: string;
  child_id: string;
  delta: number;
  source: string;
  source_key: string | null;
  reason_zh: string;
  event_date: string;
  created_at: string;
}

export interface StarWish {
  id: string;
  child_id: string;
  title_zh: string;
  icon_key: string;
  cost_stars: number;
  redeemed_count: number;
  is_active: boolean;
  ready_to_redeem?: boolean;
  created_at: string;
  updated_at: string;
}

export interface StarJarStage {
  level: number;
  title_zh: string;
  current_in_stage: number;
  stage_target: number;
  next_milestone: number;
}

export interface ChildStarSummary {
  child_id: string;
  total_earned: number;
  total_spent: number;
  available_stars: number;
  today_earned: number;
  jar_stage: StarJarStage;
  next_wish: StarWish | null;
  recent_events: StarEvent[];
}

export interface StarAwardResult {
  awarded: boolean;
  delta_applied: number;
  capped: boolean;
  duplicate: boolean;
  summary: ChildStarSummary;
}

export interface ChildStarsResponse {
  summary: ChildStarSummary;
  wishes: StarWish[];
  events: StarEvent[];
}

export type ResumeCursor = Record<string, unknown>;

export interface ResumeState {
  child_id: string;
  studio: StudioChoice;
  title_zh: string;
  subtitle_zh: string;
  cursor: ResumeCursor;
  updated_at: string;
}

export interface ChildResumeBundle {
  child_id: string;
  latest: ResumeState | null;
  by_studio: Partial<Record<StudioChoice, ResumeState>>;
  theater_completed_shows: string[];
}

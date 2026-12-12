import type { AgeInteractionMode, EnglishStageCode, MathStageCode } from "./auth";

export type TrainingTrack = "math" | "english" | "storybook" | "mixed";

export interface TimeGateState {
  locked: boolean;
  elapsed_seconds: number;
  effective_limit_seconds: number;
  remaining_seconds: number;
  message: string;
}

export interface VocabWallItem {
  id: string;
  word: string;
  category: "color" | "number" | "animal" | "food" | "object" | "body_family" | "action";
  stage: EnglishStageCode;
  icon_key: string;
  color_hex: string;
  phonics_sound: string;
  cvc_letters: string[];
  mastery_level: number;
  practiced_count: number;
}

export interface MathVisualSpec {
  kind:
    | "ten_frame"
    | "number_bond"
    | "compare_groups"
    | "pattern_train"
    | "balance_scale"
    | "flash_dots"
    | "number_line"
    | "plate_split"
    | "compare_diff"
    | "mini_shop";
  icon_key: string;
  secondary_icon_key: string;
  frame_cells: number;
  primary_count: number;
  secondary_count: number;
  interactive_make_ten: boolean;
  whole: number;
  part_a: number;
  part_b: number;
  missing_slot: "whole" | "part_b";
  left_count: number;
  right_count: number;
  compare_target: "more" | "less";
  sequence_icons: string[];
  choice_options: string[];
  left_total: number;
  right_known: number;
  flash_ms?: number;
  flash_layout?: "dice" | "split_groups" | "scattered";
  flash_group_a?: number;
  flash_group_b?: number;
  line_max?: number;
  line_start?: number;
  line_delta?: number;
  line_mode?: "hop" | "estimate";
  shop_item_name_zh?: string;
  shop_price?: number;
  shop_paid?: number;
  shop_mode?: "pay_exact" | "make_change";
}

export interface MathProblem {
  problem_id: string;
  stage: "M0" | "M1" | "M2" | "M3";
  skill_id: string;
  skill_title_zh: string;
  prompt_zh: string;
  equation_display: string;
  input_mode: "keypad" | "choice";
  choices: string[];
  expected_answer: string;
  socratic_hints?: string[];
  visual_spec: MathVisualSpec;
}

export interface BuggyStep {
  step_index: number;
  text_zh: string;
  math_expr: string;
}

export interface BuggyRobotProblem {
  problem_id: string;
  skill_id: string;
  robot_name: string;
  intro_voice_zh: string;
  question_expr: string;
  steps: BuggyStep[];
  buggy_step_index: number;
  robot_wrong_answer: string;
  true_answer: string;
  explain_fix_zh: string;
}

export interface VocabCardDTO {
  id: string;
  word: string;
  category: string;
  icon_key: string;
  color_hex: string;
  phonics_sound: string;
  cvc_letters: string[];
}

export interface StoryPageDTO {
  page_number: number;
  english_text: string;
  highlight_word: string;
  icon_key: string;
  accent_color: string;
}

export interface EnglishActivity {
  activity_id: string;
  kind: "listen_pick" | "cvc_blend" | "micro_story" | "magic_canvas";
  spoken_english: string;
  coach_intro_zh: string;
  answer_word_id: string;
  options: VocabCardDTO[];
  cvc_target: VocabCardDTO | null;
  story_pages: StoryPageDTO[];
  magic_slots: Record<string, VocabCardDTO[]>;
}

export interface DirectorCard {
  card_id: string;
  domain: "english" | "math";
  skill_id: string;
  title_zh: string;
  spoken_english_cue: string;
  parent_script_zh: string;
  props_needed_zh: string;
  icon_key: string;
  duration_minutes: number;
}

export interface MissionStep {
  step_id: string;
  index: number;
  kind: "math" | "buggy_robot" | "english" | "director_card";
  completed: boolean;
  outcome?: "correct" | "skipped" | "guided" | null;
  attempt_count?: number;
  math_problem: MathProblem | null;
  buggy_robot: BuggyRobotProblem | null;
  english_activity: EnglishActivity | null;
  director_card: DirectorCard | null;
}

export interface MissionSession {
  session_id: string;
  child_id: string;
  child_name: string;
  mode: AgeInteractionMode;
  track: TrainingTrack;
  math_stage: string;
  english_stage: string;
  steps: MissionStep[];
  time_gate: TimeGateState;
  current_step_idx?: number;
  resumed?: boolean;
}

export interface MasteryRecord {
  child_id: string;
  domain: "math" | "english" | "ai_literacy";
  skill_id: string;
  level: number;
  streak: number;
  wrong_streak: number;
  total_attempts: number;
  correct_attempts: number;
  needs_review: boolean;
  last_practiced: string | null;
}

export interface ParentReport {
  child_id: string;
  report_date: string;
  summary_headline: string;
  strengths: string[];
  focus_points: string[];
  dinner_table_prompts: string[];
}

export interface StepSubmissionResult {
  correct: boolean;
  step_completed: boolean;
  session_completed: boolean;
  coach_feedback_zh: string;
  spoken_english_replay: string;
  updated_mastery: MasteryRecord | null;
  parent_report: ParentReport | null;
  stars_earned?: number;
}

export interface SessionStats {
  child_id: string;
  session_date: string;
  elapsed_seconds: number;
  bonus_seconds: number;
  completed_missions: number;
}

export interface ChildHistorySummary {
  total_elapsed_seconds: number;
  total_completed_missions: number;
  active_days: number;
}

export interface ChildHistoryResponse {
  child_id: string;
  days: number;
  sessions: SessionStats[];
  reports: ParentReport[];
  summary: ChildHistorySummary;
}

export type ReviewDueReason = "struggled" | "overdue" | "due_today";

export interface ReviewItem {
  domain: "math" | "english" | "ai_literacy";
  skill_id: string;
  label: string;
  level: number;
  due_reason: ReviewDueReason;
  overdue_days: number;
  next_review_date: string;
  priority_score: number;
  last_practiced: string | null;
}

export interface ReviewQueueSummary {
  child_id: string;
  as_of_date: string;
  due_total: number;
  math_due_count: number;
  english_due_count: number;
  math_due: ReviewItem[];
  english_due: ReviewItem[];
  recommended_track: "math" | "english" | null;
}

export type DevelopmentalDomainKey =
  | "science_math"
  | "language_story"
  | "art_creation"
  | "social_habits"
  | "health_outdoor";

export interface DevelopmentalDomainItem {
  domain_key: DevelopmentalDomainKey;
  title_zh: string;
  active: boolean;
  summary_zh: string;
}

export interface WeeklyGrowthSummary {
  child_id: string;
  child_name: string;
  week_start: string;
  week_end: string;
  active_days: number;
  total_elapsed_seconds: number;
  total_completed_missions: number;
  prev_week_elapsed_seconds: number;
  prev_week_completed_missions: number;
  elapsed_delta_seconds: number;
  mastered_math_count: number;
  mastered_english_words: number;
  due_review_count: number;
  practiced_this_week_skills: string[];
  developmental_domains?: DevelopmentalDomainItem[];
  balance_tip_zh?: string;
  highlights_zh: string[];
  next_week_focus_zh: string[];
  dinner_table_prompt_zh: string;
  share_text_zh: string;
}

export type HeartbeatSource =
  | "general"
  | "storybook"
  | "canvas"
  | "math_lab"
  | "vocab"
  | "roleplay";

export interface ChildHeartbeatReq {
  delta_seconds: number;
  source?: HeartbeatSource;
}

export interface ChildHeartbeatResponse {
  child_id: string;
  session: SessionStats;
  time_gate: TimeGateState;
}

export interface PrintableAnswerItem {
  index: number;
  section: "math" | "english";
  label: string;
  answer: string;
  hint_zh: string;
}

export type PrintableSubject = "both" | "math" | "english";

export interface PrintableWorksheetDTO {
  child_name: string;
  age_years: number;
  generated_date: string;
  math_stage: string;
  english_stage: string;
  seed: number;
  subject: PrintableSubject;
  math_items: Array<{
    prompt_zh: string;
    equation_display: string;
    icon_key: string;
    count_a: number;
    count_b: number;
  }>;
  english_items: VocabCardDTO[];
  answer_key: PrintableAnswerItem[];
  offline_game_tip_zh: string;
}

export type { AgeInteractionMode, EnglishStageCode, MathStageCode };

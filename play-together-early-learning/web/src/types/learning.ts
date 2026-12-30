import type { AgeInteractionMode, EnglishStageCode, MathStageCode } from "./auth";
import type { BuggyRobotProblem, BuggyStep, MathProblem, MathVisualSpec } from "./math";

export type { BuggyRobotProblem, BuggyStep, MathProblem, MathVisualSpec };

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
  category:
    | "color"
    | "number"
    | "animal"
    | "food"
    | "object"
    | "body"
    | "family"
    | "weather"
    | "feeling"
    | "home"
    | "action"
    | "body_family";
  stage: EnglishStageCode;
  icon_key: string;
  color_hex: string;
  phonics_sound: string;
  cvc_letters: string[];
  badge_emoji?: string;
  visual_hint_zh?: string;
  example_sentence_en?: string;
  mastery_level: number;
  practiced_count: number;
  needs_review?: boolean;
  streak?: number;
  wrong_streak?: number;
  next_review_date?: string | null;
  due_for_review?: boolean;
}

export interface VocabCardDTO {
  id: string;
  word: string;
  category: string;
  icon_key: string;
  color_hex: string;
  phonics_sound: string;
  cvc_letters: string[];
  badge_emoji?: string;
  visual_hint_zh?: string;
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
  cvc_missing_index?: number | null;
  cvc_choices?: string[];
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
  scene_tag?: string;
  tip_2yo_zh?: string;
  tip_4yo_zh?: string;
  related_vocab_ids?: string[];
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
  listen_count?: number;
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
  target_studio?: string;
  target_tab?: string | null;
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

export type {
  CompletePrintableReq,
  CompletePrintableRes,
  PrintableAnswerItem,
  PrintableEnglishMatchDTO,
  PrintableEnglishMatchRight,
  PrintableEnglishPairAnswer,
  PrintableMathItem,
  PrintablePrintKind,
  PrintableSpatialItem,
  PrintableSubject,
  PrintableTracingItem,
  PrintableVisualPayload,
  PrintableWorksheetDTO,
} from "./printable";

export interface StageProgressInfo {
  current_stage: string;
  next_stage: string | null;
  goal_zh: string;
  mastered_count: number;
  required_count: number;
  percent: number;
  age_ceiling: string;
  held_by_struggle: boolean;
  ceiling_reached: boolean;
}

export interface VocabMatrixItem {
  id: string;
  word: string;
  category: string;
  stage: string;
  status: "mastered" | "practicing" | "needs_review" | "unseen";
  level: number;
  streak: number;
  wrong_streak: number;
  total_attempts: number;
  listen_count: number;
  needs_review: boolean;
  next_review_date: string | null;
}

export interface WeakSkillItem {
  domain: "math" | "english";
  skill_id: string;
  label: string;
  level: number;
  wrong_streak: number;
  total_attempts: number;
  needs_review: boolean;
  next_review_date: string | null;
}

export interface ParentActionOverview {
  child_id: string;
  math_progress: StageProgressInfo;
  english_progress: StageProgressInfo;
  vocab_summary: {
    mastered: number;
    practicing: number;
    needs_review: number;
    unseen: number;
  };
  vocab_matrix: VocabMatrixItem[];
  weak_math_skills: WeakSkillItem[];
  weak_phonics_skills: WeakSkillItem[];
}

export type { AgeInteractionMode, EnglishStageCode, MathStageCode };

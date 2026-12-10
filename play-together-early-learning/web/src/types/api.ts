export type AgeInteractionMode = "explorer" | "director";

export interface VocabWallItem {
  id: string;
  word: string;
  category: "color" | "number" | "animal" | "food" | "object" | "body_family" | "action";
  stage: string;
  icon_key: string;
  color_hex: string;
  phonics_sound: string;
  cvc_letters: string[];
  mastery_level: number;
  practiced_count: number;
}
export type TrainingTrack = "math" | "english" | "storybook" | "mixed";

export interface ChildProfile {
  id: string;
  display_name: string;
  age_years: number;
  mode: AgeInteractionMode;
  avatar_emoji: string;
  interests: string[];
  math_stage: "M0" | "M1" | "M2" | "M3";
  english_stage: "E0" | "E1" | "E2" | "E3";
  daily_limit_seconds: number;
}

export type UserRole = "admin" | "member";

export interface PublicUser {
  id: string;
  username: string;
  display_name: string;
  role: UserRole;
  created_at: string;
}

export interface UserDailyQuota {
  user_id: string;
  usage_date: string;
  ai_calls: number;
  image_calls: number;
  tts_calls: number;
  stt_calls: number;
  estimated_cost_usd: number;
  budget_limit_usd: number;
  ai_call_limit: number;
  image_limit: number;
}

export interface InviteCode {
  id: string;
  code: string;
  note: string;
  created_by: string;
  max_uses: number;
  used_count: number;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface AuthStatusDTO {
  required: boolean;
  authenticated: boolean;
  hasUsers: boolean;
  inviteRequired: boolean;
  user: PublicUser | null;
}

export interface AuthResponseDTO {
  authenticated: boolean;
  user: PublicUser;
}

export interface RegisterReq {
  username: string;
  password: string;
  display_name?: string;
  invite_code?: string;
}

export interface LoginReq {
  username: string;
  password: string;
}

export type MathStageCode = "M0" | "M1" | "M2" | "M3";
export type EnglishStageCode = "E0" | "E1" | "E2" | "E3";

export interface CreateChildReq {
  display_name: string;
  age_years: number;
  mode: AgeInteractionMode;
  avatar_emoji?: string;
  interests?: string[];
  math_stage?: MathStageCode;
  english_stage?: EnglishStageCode;
  daily_limit_seconds?: number;
}

export interface UpdateChildReq {
  display_name?: string;
  age_years?: number;
  mode?: AgeInteractionMode;
  avatar_emoji?: string;
  interests?: string[];
  daily_limit_seconds?: number;
  math_stage?: MathStageCode;
  english_stage?: EnglishStageCode;
}

export interface CreateInviteReq {
  code?: string;
  note?: string;
  max_uses?: number;
  expires_in_days?: number | null;
}

export interface QuotaErrorBody {
  detail: string;
  code?: string;
  retry_after_seconds?: number;
  quota?: UserDailyQuota | null;
}

export interface TimeGateState {
  locked: boolean;
  elapsed_seconds: number;
  effective_limit_seconds: number;
  remaining_seconds: number;
  message: string;
}

export interface MaskedSlotSummary {
  slot_label: string;
  masked_key: string;
  base_url: string;
  active: boolean;
}

export interface BudgetSummary {
  configured_slots: MaskedSlotSummary[];
  total_cost_usd: number;
  budget_limit_usd: number;
  over_budget: boolean;
  call_count: number;
  ai_live: boolean;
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

export interface EarnedSticker {
  id: string;
  child_id: string;
  english_phrase: string;
  icon_key: string;
  color_hex: string;
  quantity: number;
  image_url: string | null;
  sketch_url: string | null;
  model_used: string;
  created_at: string;
}

export interface IllustratedStoryPage {
  page_number: number;
  english_text: string;
  chinese_caption: string;
  highlight_words: string[];
  scene_illustration_en?: string;
  image_url: string | null;
}

export interface IllustratedStorybook {
  id: string;
  child_id: string;
  title_en: string;
  title_zh: string;
  protagonist: string;
  theme: string;
  status: "illustrating" | "ready" | "partial";
  split_reason_zh: string;
  character_bible_en?: string;
  setting_en?: string;
  art_style_en?: string;
  story_idea_zh?: string;
  pages: IllustratedStoryPage[];
  model_used: string;
  created_at: string;
}

export interface StepSubmissionResult {
  correct: boolean;
  step_completed: boolean;
  session_completed: boolean;
  coach_feedback_zh: string;
  spoken_english_replay: string;
  updated_mastery: MasteryRecord | null;
  parent_report: ParentReport | null;
}

export interface BootstrapDTO {
  children: ChildProfile[];
  time_gates: Record<string, TimeGateState>;
  budget: BudgetSummary;
  user: PublicUser;
  quota: UserDailyQuota;
}

export interface ParentDashboardDTO {
  children: ChildProfile[];
  time_gates: Record<string, TimeGateState>;
  mastery_by_child: Record<string, MasteryRecord[]>;
  reports: Record<string, ParentReport | null>;
  stickers_by_child: Record<string, EarnedSticker[]>;
  budget: BudgetSummary;
  quota: UserDailyQuota;
}

export interface PrintableWorksheetDTO {
  child_name: string;
  age_years: number;
  generated_date: string;
  math_stage: string;
  english_stage: string;
  math_items: Array<{
    prompt_zh: string;
    equation_display: string;
    icon_key: string;
    count_a: number;
    count_b: number;
  }>;
  english_items: VocabCardDTO[];
  offline_game_tip_zh: string;
}

export type {
  HostEmotion,
  RoleplayQuickReply,
  RoleplayScenario,
  RoleplayTurnResponse,
  TheaterAct,
  TheaterCategory,
  TheaterStageTheme,
} from "./theater";

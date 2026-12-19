import type { AgeInteractionMode, ParentPinStatus, PublicUser, UserDailyQuota } from "./auth";
import type {
  ChildStarSummary,
  ResumeState,
  StarWish,
} from "./progress";
import type {
  EnglishStageCode,
  MasteryRecord,
  MathStageCode,
  ParentReport,
  ReviewQueueSummary,
  TimeGateState,
} from "./learning";

export type {
  AdminUserStatusResponse,
  AdminUserSummary,
  AdminUsersResponse,
  ChangePasswordReq,
  ChangePasswordResult,
  QuotaOverrideReq,
  QuotaUpdateResponse,
  ResetUserPasswordResult,
  RevokeOtherSessionsResult,
  RevokeSessionResult,
  UpdateDisplayNameReq,
  UserQuotaPolicy,
  UserSessionInfo,
  UserSessionsResponse,
  AgeInteractionMode,
  AuthResponseDTO,
  AuthStatusDTO,
  CreateChildReq,
  CreateInviteReq,
  EnglishStageCode,
  InviteCode,
  LoginReq,
  MathStageCode,
  ParentPinStatus,
  PublicUser,
  QuotaErrorBody,
  RegisterReq,
  UpdateChildReq,
  UserDailyQuota,
  UserRole,
} from "./auth";

export type {
  BuggyRobotProblem,
  BuggyStep,
  ChildHeartbeatReq,
  ChildHeartbeatResponse,
  ChildHistoryResponse,
  ChildHistorySummary,
  DevelopmentalDomainItem,
  DevelopmentalDomainKey,
  DirectorCard,
  EnglishActivity,
  HeartbeatSource,
  MasteryRecord,
  MathProblem,
  MathVisualSpec,
  MissionSession,
  MissionStep,
  ParentReport,
  PrintableAnswerItem,
  PrintableEnglishMatchDTO,
  PrintableMathItem,
  PrintablePrintKind,
  PrintableSpatialItem,
  PrintableSubject,
  PrintableTracingItem,
  PrintableWorksheetDTO,
  CompletePrintableReq,
  CompletePrintableRes,
  ReviewDueReason,
  ReviewItem,
  ReviewQueueSummary,
  SessionStats,
  StepSubmissionResult,
  StoryPageDTO,
  TimeGateState,
  TrainingTrack,
  VocabCardDTO,
  VocabWallItem,
  WeeklyGrowthSummary,
} from "./learning";

export interface ChildProfile {
  id: string;
  display_name: string;
  age_years: number;
  mode: AgeInteractionMode;
  avatar_emoji: string;
  interests: string[];
  math_stage: MathStageCode;
  english_stage: EnglishStageCode;
  daily_limit_seconds: number;
  birth_date?: string;
  gender?: "" | "girl" | "boy" | "other";
  hidden_studios?: string[];
  bedtime_hour?: number;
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

export interface EarnedSticker {
  id: string;
  child_id: string;
  english_phrase: string;
  icon_key: string;
  color_hex: string;
  quantity: number;
  image_url: string | null;
  sketch_url: string | null;
  audio_url?: string | null;
  model_used: string;
  created_at: string;
}

export interface IllustratedStoryPage {
  page_number: number;
  english_text: string;
  chinese_caption: string;
  highlight_words: string[];
  scene_illustration_en?: string;
  parent_prompt_zh?: string;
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
  partial_reason: string;
  character_bible_en?: string;
  setting_en?: string;
  art_style_en?: string;
  art_style_key?: string;
  story_idea_zh?: string;
  review_questions?: string[];
  is_favorite?: boolean;
  is_read?: boolean;
  sequel_of_id?: string;
  episode_number?: number;
  pages: IllustratedStoryPage[];
  model_used: string;
  created_at: string;
}

export interface BootstrapDTO {
  children: ChildProfile[];
  time_gates: Record<string, TimeGateState>;
  review_queues?: Record<string, ReviewQueueSummary>;
  star_summaries?: Record<string, ChildStarSummary>;
  star_jar_skins?: Record<string, import("./w4a").StarJarSkinId>;
  resume_states?: Record<string, ResumeState | null>;
  parent_pin_status?: ParentPinStatus;
  budget: BudgetSummary;
  user: PublicUser;
  quota: UserDailyQuota;
}

export interface ParentDashboardDTO {
  children: ChildProfile[];
  time_gates: Record<string, TimeGateState>;
  mastery_by_child: Record<string, MasteryRecord[]>;
  review_queues?: Record<string, ReviewQueueSummary>;
  star_summaries?: Record<string, ChildStarSummary>;
  wishes_by_child?: Record<string, StarWish[]>;
  reports: Record<string, ParentReport | null>;
  stickers_by_child: Record<string, EarnedSticker[]>;
  parent_pin_status?: ParentPinStatus;
  budget: BudgetSummary;
  user?: PublicUser;
  quota: UserDailyQuota;
}

export type {
  BedtimeLanguageMode,
  BedtimeMood,
  BedtimePlaylistItem,
  BedtimePlaylistResponse,
  BedtimeSeries,
  BedtimeSootheTheme,
  CreateBedtimeTaleReq,
  ParentVoicePlayMode,
  UpdateBedtimePreferencesReq,
} from "./bedtime";

export type {
  ChildResumeBundle,
  ChildStarSummary,
  ChildStarsResponse,
  ClientAwardSource,
  ResumeCursor,
  ResumeState,
  StarAwardResult,
  StarEvent,
  StarJarStage,
  StarWish,
} from "./progress";

export type {
  HostEmotion,
  RoleplayQuickReply,
  RoleplayScenario,
  RoleplayTurnResponse,
  TheaterAct,
  TheaterCategory,
  TheaterStageTheme,
} from "./theater";

export type {
  BodyGrowthSnapshot,
  CheckinHabitResult,
  CreateHabitReq,
  CreateMilestoneReq,
  DailyCompanionCell,
  FamilyHabitItem,
  FamilyMomentsOverview,
  GrowthAlbumResponse,
  GrowthMilestone,
  MilestoneCategory,
  TimelineEntry,
  TimelineEntryKind,
} from "./companion";

export type {
  BadgeCategory,
  BadgeStatus,
  CoPlayAnswerResult,
  CoPlayChoice,
  CoPlayKind,
  CoPlayRoundDTO,
  CoPlayTeacherCard,
  DailyPlanBucket,
  DailyPlanDTO,
  DailyPlanStep,
  FamilySharedWish,
  FamilyWishesBundle,
  JarSkinStatus,
  SaveStickerBoardReq,
  SiblingContribution,
  StarJarSkinId,
  StickerAlbumDTO,
  StickerPlacement,
  StickerSceneId,
} from "./w4a";

export type AgeInteractionMode = "explorer" | "director";

export type UserRole = "admin" | "member";

export type MathStageCode = "M0" | "M1" | "M2" | "M3";
export type EnglishStageCode = "E0" | "E1" | "E2" | "E3";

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
  bootstrapBlocked?: boolean;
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

export interface CreateChildReq {
  display_name: string;
  age_years: number;
  mode: AgeInteractionMode;
  avatar_emoji?: string;
  interests?: string[];
  math_stage?: MathStageCode;
  english_stage?: EnglishStageCode;
  daily_limit_seconds?: number;
  birth_date?: string;
  gender?: "" | "girl" | "boy" | "other";
  hidden_studios?: string[];
  bedtime_hour?: number;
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
  birth_date?: string;
  gender?: "" | "girl" | "boy" | "other";
  hidden_studios?: string[];
  bedtime_hour?: number;
  parent_pin?: string;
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

export interface UserSessionInfo {
  id: string;
  created_at: string;
  expires_at: string;
  last_seen_at: string;
  user_agent: string;
  ip_address: string;
  is_current: boolean;
}

export interface UserSessionsResponse {
  sessions: UserSessionInfo[];
}

export interface RevokeSessionResult {
  revoked: boolean;
  id: string;
  was_current: boolean;
}

export interface RevokeOtherSessionsResult {
  revoked_count: number;
}

export interface UpdateDisplayNameReq {
  display_name: string;
}

export interface ChangePasswordReq {
  current_password: string;
  new_password: string;
}

export interface ChangePasswordResult {
  changed: boolean;
  revoked_other_sessions: number;
}

export interface UserQuotaPolicy {
  daily_budget_usd: number;
  daily_ai_call_limit: number;
  daily_image_limit: number;
}

export interface AdminUserSummary extends PublicUser {
  is_active: boolean;
  last_login_at: string | null;
  today_quota: UserDailyQuota;
  quota_override: UserQuotaPolicy | null;
}

export interface AdminUsageSummary {
  usage_date: string;
  total_users: number;
  active_users: number;
  total_ai_calls: number;
  total_image_calls: number;
  total_tts_calls: number;
  total_stt_calls: number;
  total_estimated_cost_usd: number;
}

export interface AdminUsersResponse {
  users: AdminUserSummary[];
  default_quota: UserQuotaPolicy;
  summary: AdminUsageSummary;
}

export type QuotaOverrideReq =
  | { reset_to_default: true }
  | (UserQuotaPolicy & { reset_to_default?: false });

export interface QuotaUpdateResponse {
  user_id: string;
  quota_override: UserQuotaPolicy | null;
  effective_quota: UserDailyQuota;
}

export interface SetUserStatusReq {
  is_active: boolean;
}

export interface AdminUserStatusResponse {
  user: AdminUserSummary;
}

export interface ResetUserPasswordReq {
  new_password: string;
}

export interface ResetUserPasswordResult {
  reset: boolean;
  user_id: string;
  revoked_sessions: number;
}

export interface ParentPinStatus {
  is_custom_pin: boolean;
  console_lock_enabled: boolean;
}

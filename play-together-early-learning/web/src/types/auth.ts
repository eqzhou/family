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

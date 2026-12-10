import type {
  AuthResponseDTO,
  AuthStatusDTO,
  ChangePasswordReq,
  ChangePasswordResult,
  ChildProfile,
  CreateChildReq,
  CreateInviteReq,
  InviteCode,
  LoginReq,
  PublicUser,
  RegisterReq,
  RevokeOtherSessionsResult,
  RevokeSessionResult,
  UpdateDisplayNameReq,
  UserDailyQuota,
  UserSessionsResponse,
} from "../types/api";
import { notifyAuthRequired, requestJson } from "./httpCore.ts";

export const authApi = {
  getAuthStatus(): Promise<AuthStatusDTO> {
    return requestJson<AuthStatusDTO>("/api/auth/status");
  },

  registerAccount(req: RegisterReq): Promise<AuthResponseDTO> {
    return requestJson<AuthResponseDTO>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(req),
    });
  },

  loginAccount(req: LoginReq): Promise<AuthResponseDTO> {
    return requestJson<AuthResponseDTO>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(req),
    });
  },

  logoutAccount(): Promise<{ authenticated: boolean }> {
    return requestJson<{ authenticated: boolean }>("/api/auth/logout", {
      method: "POST",
      body: JSON.stringify({}),
    });
  },

  getMe(): Promise<{ user: PublicUser; quota: UserDailyQuota }> {
    return requestJson<{ user: PublicUser; quota: UserDailyQuota }>("/api/auth/me");
  },

  updateDisplayName(displayName: string): Promise<{ user: PublicUser }> {
    const body: UpdateDisplayNameReq = { display_name: displayName };
    return requestJson<{ user: PublicUser }>("/api/auth/me", {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },

  changePassword(currentPassword: string, newPassword: string): Promise<ChangePasswordResult> {
    const body: ChangePasswordReq = {
      current_password: currentPassword,
      new_password: newPassword,
    };
    return requestJson<ChangePasswordResult>("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  listSessions(): Promise<UserSessionsResponse> {
    return requestJson<UserSessionsResponse>("/api/auth/sessions");
  },

  async revokeSession(sessionId: string): Promise<RevokeSessionResult> {
    const result = await requestJson<RevokeSessionResult>(
      `/api/auth/sessions/${encodeURIComponent(sessionId)}`,
      { method: "DELETE" },
    );
    if (result.was_current) notifyAuthRequired();
    return result;
  },

  revokeOtherSessions(): Promise<RevokeOtherSessionsResult> {
    return requestJson<RevokeOtherSessionsResult>("/api/auth/sessions/revoke-others", {
      method: "POST",
      body: JSON.stringify({}),
    });
  },

  listInvites(): Promise<{ invites: InviteCode[]; env_invite_configured: boolean }> {
    return requestJson<{ invites: InviteCode[]; env_invite_configured: boolean }>(
      "/api/admin/invites",
    );
  },

  createInvite(req: CreateInviteReq): Promise<{ invite: InviteCode }> {
    return requestJson<{ invite: InviteCode }>("/api/admin/invites", {
      method: "POST",
      body: JSON.stringify(req),
    });
  },

  revokeInvite(inviteId: string): Promise<{ revoked: true; id: string }> {
    return requestJson<{ revoked: true; id: string }>(
      `/api/admin/invites/${encodeURIComponent(inviteId)}`,
      { method: "DELETE" },
    );
  },

  createChild(req: CreateChildReq): Promise<ChildProfile> {
    return requestJson<ChildProfile>("/api/parent/children", {
      method: "POST",
      body: JSON.stringify(req),
    });
  },

  deleteChild(childId: string): Promise<{ deleted: true; child_id: string }> {
    return requestJson<{ deleted: true; child_id: string }>(
      `/api/parent/children/${encodeURIComponent(childId)}`,
      { method: "DELETE" },
    );
  },
};

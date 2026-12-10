import type {
  AuthResponseDTO,
  AuthStatusDTO,
  ChildProfile,
  CreateChildReq,
  CreateInviteReq,
  InviteCode,
  LoginReq,
  PublicUser,
  RegisterReq,
  UserDailyQuota,
} from "../types/api";
import { requestJson } from "./httpCore";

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

import type {
  AdminUserStatusResponse,
  AdminUsersResponse,
  QuotaOverrideReq,
  QuotaUpdateResponse,
  ResetUserPasswordResult,
} from "../types/api";
import { notifyAuthRequired, requestJson } from "./httpCore.ts";

const adminBase = "/api/admin/users";

export const adminApi = {
  listAdminUsers(): Promise<AdminUsersResponse> {
    return requestJson<AdminUsersResponse>(adminBase);
  },

  setAdminUserStatus(userId: string, isActive: boolean): Promise<AdminUserStatusResponse> {
    return requestJson<AdminUserStatusResponse>(`${adminBase}/${encodeURIComponent(userId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: isActive }),
    });
  },

  async resetAdminUserPassword(userId: string, newPassword: string, currentUserId?: string): Promise<ResetUserPasswordResult> {
    const result = await requestJson<ResetUserPasswordResult>(
      `${adminBase}/${encodeURIComponent(userId)}/reset-password`,
      {
        method: "POST",
        body: JSON.stringify({ new_password: newPassword }),
      },
    );
    if (userId === currentUserId) notifyAuthRequired();
    return result;
  },

  setAdminUserQuota(userId: string, req: QuotaOverrideReq): Promise<QuotaUpdateResponse> {
    return requestJson<QuotaUpdateResponse>(`${adminBase}/${encodeURIComponent(userId)}/quota`, {
      method: "PUT",
      body: JSON.stringify(req),
    });
  },
};

import type {
  BatchCheckinReq,
  BatchCheckinResult,
  CheckinHabitReqPayload,
  CheckinHabitResult,
  CreateHabitReq,
  CreateMilestoneReq,
  FamilyHabitItem,
  FamilyHistoryResponse,
  FamilyMomentsOverview,
  GrowthAlbumResponse,
  GrowthMilestone,
  RevokeCheckinResult,
  UpdateHabitReq,
  UpdateMilestoneReq,
} from "../types/companion";
import { requestJson } from "./httpCore.ts";

export interface GrowthAlbumQueryOptions {
  q?: string;
  month?: string;
  kind?: string;
  offset?: number;
  limit?: number;
}

export const companionApi = {
  getGrowthAlbum(
    childId: string,
    options?: GrowthAlbumQueryOptions,
  ): Promise<GrowthAlbumResponse> {
    const params = new URLSearchParams();
    if (options?.q?.trim()) params.set("q", options.q.trim());
    if (options?.month?.trim()) params.set("month", options.month.trim());
    if (options?.kind && options.kind !== "all") params.set("kind", options.kind);
    if (typeof options?.offset === "number" && options.offset > 0) {
      params.set("offset", String(options.offset));
    }
    if (typeof options?.limit === "number") params.set("limit", String(options.limit));
    const qs = params.toString();
    return requestJson<GrowthAlbumResponse>(
      `/api/growth-album/${encodeURIComponent(childId)}${qs ? `?${qs}` : ""}`,
    );
  },

  createGrowthMilestone(
    childId: string,
    payload: CreateMilestoneReq,
  ): Promise<{ milestone: GrowthMilestone; stars_earned: number }> {
    return requestJson<{ milestone: GrowthMilestone; stars_earned: number }>(
      `/api/growth-album/${encodeURIComponent(childId)}/milestones`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
  },

  updateGrowthMilestone(
    childId: string,
    milestoneId: string,
    payload: UpdateMilestoneReq,
  ): Promise<{ milestone: GrowthMilestone }> {
    return requestJson<{ milestone: GrowthMilestone }>(
      `/api/growth-album/${encodeURIComponent(childId)}/milestones/${encodeURIComponent(milestoneId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
  },

  deleteGrowthMilestone(childId: string, milestoneId: string): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>(
      `/api/growth-album/${encodeURIComponent(childId)}/milestones/${encodeURIComponent(milestoneId)}`,
      { method: "DELETE" },
    );
  },

  getFamilyMoments(childId: string): Promise<FamilyMomentsOverview> {
    return requestJson<FamilyMomentsOverview>(
      `/api/family-moments/${encodeURIComponent(childId)}`,
    );
  },

  getFamilyHistory(childId: string, month?: string): Promise<FamilyHistoryResponse> {
    const qs = month ? `?month=${encodeURIComponent(month)}` : "";
    return requestJson<FamilyHistoryResponse>(
      `/api/family-moments/${encodeURIComponent(childId)}/history${qs}`,
    );
  },

  checkinFamilyHabit(
    childId: string,
    habitIdOrPayload: string | CheckinHabitReqPayload,
    noteZh = "",
  ): Promise<CheckinHabitResult> {
    const body: CheckinHabitReqPayload =
      typeof habitIdOrPayload === "string"
        ? { habit_id: habitIdOrPayload, note_zh: noteZh }
        : habitIdOrPayload;
    return requestJson<CheckinHabitResult>(
      `/api/family-moments/${encodeURIComponent(childId)}/checkins`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    );
  },

  revokeFamilyCheckin(
    childId: string,
    habitId: string,
    dateIso?: string,
  ): Promise<RevokeCheckinResult> {
    const qs = dateIso ? `?date=${encodeURIComponent(dateIso)}` : "";
    return requestJson<RevokeCheckinResult>(
      `/api/family-moments/${encodeURIComponent(childId)}/checkins/${encodeURIComponent(habitId)}${qs}`,
      { method: "DELETE" },
    );
  },

  batchCheckinFamilyHabits(payload: BatchCheckinReq): Promise<BatchCheckinResult> {
    return requestJson<BatchCheckinResult>("/api/family-moments/batch-checkins", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  createFamilyHabit(childId: string, payload: CreateHabitReq): Promise<FamilyHabitItem> {
    return requestJson<FamilyHabitItem>(
      `/api/family-moments/${encodeURIComponent(childId)}/habits`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
  },

  updateFamilyHabit(
    childId: string,
    habitId: string,
    payload: UpdateHabitReq,
  ): Promise<FamilyHabitItem> {
    return requestJson<FamilyHabitItem>(
      `/api/family-moments/${encodeURIComponent(childId)}/habits/${encodeURIComponent(habitId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
  },

  reorderFamilyHabits(childId: string, orderedIds: string[]): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>(
      `/api/family-moments/${encodeURIComponent(childId)}/habits/reorder`,
      {
        method: "POST",
        body: JSON.stringify({ ordered_ids: orderedIds }),
      },
    );
  },

  restoreFamilyHabit(childId: string, habitId: string): Promise<FamilyHabitItem> {
    return requestJson<FamilyHabitItem>(
      `/api/family-moments/${encodeURIComponent(childId)}/habits/${encodeURIComponent(habitId)}/restore`,
      { method: "POST" },
    );
  },

  deleteFamilyHabit(childId: string, habitId: string): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>(
      `/api/family-moments/${encodeURIComponent(childId)}/habits/${encodeURIComponent(habitId)}`,
      { method: "DELETE" },
    );
  },
};

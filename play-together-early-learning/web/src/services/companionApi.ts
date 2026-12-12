import type {
  CheckinHabitResult,
  CreateHabitReq,
  CreateMilestoneReq,
  FamilyHabitItem,
  FamilyMomentsOverview,
  GrowthAlbumResponse,
  GrowthMilestone,
} from "../types/api";
import { requestJson } from "./httpCore.ts";

export const companionApi = {
  getGrowthAlbum(childId: string): Promise<GrowthAlbumResponse> {
    return requestJson<GrowthAlbumResponse>(
      `/api/growth-album/${encodeURIComponent(childId)}`,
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

  checkinFamilyHabit(
    childId: string,
    habitId: string,
    noteZh = "",
  ): Promise<CheckinHabitResult> {
    return requestJson<CheckinHabitResult>(
      `/api/family-moments/${encodeURIComponent(childId)}/checkins`,
      {
        method: "POST",
        body: JSON.stringify({ habit_id: habitId, note_zh: noteZh }),
      },
    );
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

  deleteFamilyHabit(childId: string, habitId: string): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>(
      `/api/family-moments/${encodeURIComponent(childId)}/habits/${encodeURIComponent(habitId)}`,
      { method: "DELETE" },
    );
  },
};

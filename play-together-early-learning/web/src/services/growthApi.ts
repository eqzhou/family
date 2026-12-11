import type {
  ChildHeartbeatReq,
  ChildHeartbeatResponse,
  ChildHistoryResponse,
  HeartbeatSource,
  ReviewQueueSummary,
  WeeklyGrowthSummary,
} from "../types/api";
import { requestJson } from "./httpCore.ts";

export const growthApi = {
  getChildHistory(childId: string, days = 14): Promise<ChildHistoryResponse> {
    return requestJson<ChildHistoryResponse>(
      `/api/parent/children/${encodeURIComponent(childId)}/history?days=${days}`,
    );
  },

  getChildReviewQueue(childId: string): Promise<ReviewQueueSummary> {
    return requestJson<ReviewQueueSummary>(
      `/api/children/${encodeURIComponent(childId)}/review-queue`,
    );
  },

  getChildWeeklySummary(childId: string): Promise<WeeklyGrowthSummary> {
    return requestJson<WeeklyGrowthSummary>(
      `/api/parent/children/${encodeURIComponent(childId)}/weekly-summary`,
    );
  },

  sendChildHeartbeat(
    childId: string,
    payload: { deltaSeconds?: number; source?: HeartbeatSource },
  ): Promise<ChildHeartbeatResponse> {
    const body: ChildHeartbeatReq = {
      delta_seconds: payload.deltaSeconds ?? 15,
      source: payload.source ?? "general",
    };
    return requestJson<ChildHeartbeatResponse>(
      `/api/children/${encodeURIComponent(childId)}/heartbeat`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    );
  },
};

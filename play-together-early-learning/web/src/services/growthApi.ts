import type {
  ChildHeartbeatReq,
  ChildHeartbeatResponse,
  ChildHistoryResponse,
  HeartbeatSource,
  MasteryRecord,
  ParentActionOverview,
  ReviewQueueSummary,
  WeeklyGrowthSummary,
} from "../types/learning";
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

  prioritizeReviewItem(
    childId: string,
    domain: "math" | "english",
    skillId: string,
  ): Promise<{ mastery: MasteryRecord; review_queue: ReviewQueueSummary }> {
    return requestJson<{ mastery: MasteryRecord; review_queue: ReviewQueueSummary }>(
      `/api/children/${encodeURIComponent(childId)}/review-queue/prioritize`,
      {
        method: "POST",
        body: JSON.stringify({ domain, skill_id: skillId }),
      },
    );
  },

  getChildActionOverview(childId: string): Promise<ParentActionOverview> {
    return requestJson<ParentActionOverview>(
      `/api/parent/children/${encodeURIComponent(childId)}/action-overview`,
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

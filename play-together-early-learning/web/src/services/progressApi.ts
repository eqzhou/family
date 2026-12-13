import type { StudioChoice } from "../data/studioCatalog";
import type {
  ChildResumeBundle,
  ChildStarSummary,
  ChildStarsResponse,
  ClientAwardSource,
  ResumeCursor,
  ResumeState,
  StarAwardResult,
  StarWish,
} from "../types/api";
import { requestJson } from "./httpCore.ts";
import { getCurrentUserId } from "./userScope.ts";

// Keep the latest unsent page per studio. A slow earlier PUT must finish first.
type Save = () => Promise<ResumeState>;
const pending = new Map<string, { next?: Save }>();

async function saveInOrder(key: string, user: string, save: Save): Promise<void> {
  const running = pending.get(key);
  if (running) {
    running.next = save;
    return;
  }
  const slot: { next?: Save } = { next: save };
  pending.set(key, slot);
  try {
    while (slot.next && user === getCurrentUserId()) {
      const write = slot.next;
      slot.next = undefined;
      try {
        await write();
      } catch {
        console.warn("学习进度暂时未同步，将优先保存下一次操作。");
      }
    }
  } finally {
    pending.delete(key);
  }
}

export const progressApi = {
  getChildStars(childId: string, limit = 20): Promise<ChildStarsResponse> {
    return requestJson<ChildStarsResponse>(
      `/api/children/${encodeURIComponent(childId)}/stars?limit=${Math.max(1, Math.min(limit, 50))}`,
    );
  },

  awardChildStar(
    childId: string,
    payload: {
      source: ClientAwardSource;
      delta?: number;
      reasonZh?: string;
      sourceKey?: string;
    },
  ): Promise<StarAwardResult> {
    return requestJson<StarAwardResult>(
      `/api/children/${encodeURIComponent(childId)}/stars/award`,
      {
        method: "POST",
        body: JSON.stringify({
          source: payload.source,
          delta: payload.delta ?? 1,
          reason_zh: payload.reasonZh ?? "",
          source_key: payload.sourceKey ?? null,
        }),
      },
    );
  },

  awardChildStarSafe(
    childId: string,
    payload: {
      source: ClientAwardSource;
      delta?: number;
      reasonZh?: string;
      sourceKey?: string;
    },
  ): Promise<StarAwardResult | null> {
    return this.awardChildStar(childId, payload).catch(() => null);
  },

  grantParentBonusStars(
    childId: string,
    payload: { delta: number; reasonZh: string },
  ): Promise<StarAwardResult> {
    return requestJson<StarAwardResult>(
      `/api/parent/children/${encodeURIComponent(childId)}/stars/bonus`,
      {
        method: "POST",
        body: JSON.stringify({ delta: payload.delta, reason_zh: payload.reasonZh }),
      },
    );
  },

  listChildWishes(childId: string): Promise<StarWish[]> {
    return requestJson<StarWish[]>(
      `/api/parent/children/${encodeURIComponent(childId)}/wishes`,
    );
  },

  createChildWish(
    childId: string,
    payload: { titleZh: string; costStars: number; iconKey?: string },
  ): Promise<StarWish> {
    return requestJson<StarWish>(
      `/api/parent/children/${encodeURIComponent(childId)}/wishes`,
      {
        method: "POST",
        body: JSON.stringify({
          title_zh: payload.titleZh,
          cost_stars: payload.costStars,
          icon_key: payload.iconKey ?? "star",
        }),
      },
    );
  },

  updateChildWish(
    childId: string,
    wishId: string,
    payload: { titleZh?: string; costStars?: number; iconKey?: string },
  ): Promise<StarWish> {
    return requestJson<StarWish>(
      `/api/parent/children/${encodeURIComponent(childId)}/wishes/${encodeURIComponent(wishId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          ...(payload.titleZh !== undefined ? { title_zh: payload.titleZh } : {}),
          ...(payload.costStars !== undefined ? { cost_stars: payload.costStars } : {}),
          ...(payload.iconKey !== undefined ? { icon_key: payload.iconKey } : {}),
        }),
      },
    );
  },

  deleteChildWish(childId: string, wishId: string): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>(
      `/api/parent/children/${encodeURIComponent(childId)}/wishes/${encodeURIComponent(wishId)}`,
      { method: "DELETE" },
    );
  },

  redeemChildWish(
    childId: string,
    wishId: string,
  ): Promise<{ wish: StarWish; summary: ChildStarSummary }> {
    return requestJson<{ wish: StarWish; summary: ChildStarSummary }>(
      `/api/parent/children/${encodeURIComponent(childId)}/wishes/${encodeURIComponent(wishId)}/redeem`,
      { method: "POST" },
    );
  },

  getChildResume(childId: string): Promise<ChildResumeBundle> {
    return requestJson<ChildResumeBundle>(
      `/api/children/${encodeURIComponent(childId)}/resume`,
    );
  },

  upsertChildResume(
    childId: string,
    studio: StudioChoice,
    payload: { titleZh?: string; subtitleZh?: string; cursor?: ResumeCursor },
  ): Promise<ResumeState> {
    return requestJson<ResumeState>(
      `/api/children/${encodeURIComponent(childId)}/resume/${encodeURIComponent(studio)}`,
      {
        method: "PUT",
        body: JSON.stringify({
          title_zh: payload.titleZh ?? "",
          subtitle_zh: payload.subtitleZh ?? "",
          cursor: payload.cursor ?? {},
        }),
      },
    );
  },

  upsertChildResumeSafe(
    childId: string,
    studio: StudioChoice,
    payload: { titleZh?: string; subtitleZh?: string; cursor?: ResumeCursor },
  ): void {
    const user = getCurrentUserId();
    void saveInOrder(JSON.stringify([user, childId, studio]), user, () =>
      this.upsertChildResume(childId, studio, payload),
    );
  },
};

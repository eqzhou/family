import type {
  CoPlayAnswerResult,
  CoPlayKind,
  CoPlayRoundDTO,
  DailyPlanDTO,
  FamilySharedWish,
  FamilyWishesBundle,
  SaveStickerBoardReq,
  StickerAlbumDTO,
} from "../types/w4a";
import { requestJson } from "./httpCore.ts";

export const w4aApi = {
  getDailyPlan(childId: string): Promise<DailyPlanDTO> {
    return requestJson<DailyPlanDTO>(
      `/api/children/${encodeURIComponent(childId)}/daily-plan`,
    );
  },

  getStickerAlbum(childId: string): Promise<StickerAlbumDTO> {
    return requestJson<StickerAlbumDTO>(
      `/api/children/${encodeURIComponent(childId)}/sticker-album`,
    );
  },

  saveStickerBoard(childId: string, payload: SaveStickerBoardReq): Promise<StickerAlbumDTO> {
    return requestJson<StickerAlbumDTO>(
      `/api/children/${encodeURIComponent(childId)}/sticker-board`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
    );
  },

  createCoPlayRound(payload: {
    teacherId: string;
    learnerId: string;
    kind: CoPlayKind;
    excludeId?: string;
  }): Promise<CoPlayRoundDTO> {
    return requestJson<CoPlayRoundDTO>("/api/coplay/rounds", {
      method: "POST",
      body: JSON.stringify({
        teacher_id: payload.teacherId,
        learner_id: payload.learnerId,
        kind: payload.kind,
        exclude_id: payload.excludeId ?? "",
      }),
    });
  },

  answerCoPlayRound(roundId: string, choiceId: string): Promise<CoPlayAnswerResult> {
    return requestJson<CoPlayAnswerResult>(
      `/api/coplay/rounds/${encodeURIComponent(roundId)}/answer`,
      {
        method: "POST",
        body: JSON.stringify({ choice_id: choiceId }),
      },
    );
  },

  getFamilyWishes(): Promise<FamilyWishesBundle> {
    return requestJson<FamilyWishesBundle>("/api/coplay/family-wishes");
  },

  createFamilyWish(payload: {
    titleZh: string;
    targetStars: number;
    iconKey?: string;
  }): Promise<{ wish: FamilySharedWish; bundle: FamilyWishesBundle }> {
    return requestJson<{ wish: FamilySharedWish; bundle: FamilyWishesBundle }>(
      "/api/parent/family-wishes",
      {
        method: "POST",
        body: JSON.stringify({
          title_zh: payload.titleZh,
          target_stars: payload.targetStars,
          icon_key: payload.iconKey ?? "frog",
        }),
      },
    );
  },

  deleteFamilyWish(wishId: string): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>(
      `/api/parent/family-wishes/${encodeURIComponent(wishId)}`,
      { method: "DELETE" },
    );
  },

  redeemFamilyWish(
    wishId: string,
    parentPin = "",
  ): Promise<{ wish: FamilySharedWish; bundle: FamilyWishesBundle; deductions: Record<string, number> }> {
    return requestJson<{ wish: FamilySharedWish; bundle: FamilyWishesBundle; deductions: Record<string, number> }>(
      `/api/parent/family-wishes/${encodeURIComponent(wishId)}/redeem`,
      {
        method: "POST",
        body: JSON.stringify({ parent_pin: parentPin }),
      },
    );
  },
};

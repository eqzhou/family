import type { DrawingStyleKey } from "../data/drawingCatalog";
import type { EarnedSticker } from "../types/api";
import { requestJson } from "./httpCore.ts";

export interface ColoringLineartResult {
  image_url: string;
  idea_zh: string;
  idea_en: string;
  prompt: string;
}

export const drawingApi = {
  saveRawSketch(
    childId: string,
    payload: { sketchDataUrl: string; caption?: string; clientRequestId?: string },
  ): Promise<{ sticker: EarnedSticker; stars_earned: number }> {
    return requestJson<{ sticker: EarnedSticker; stars_earned: number }>(
      "/api/magic-canvas/save-sketch",
      {
        method: "POST",
        body: JSON.stringify({
          child_id: childId,
          sketch_data_url: payload.sketchDataUrl,
          caption: payload.caption ?? "",
          client_request_id: payload.clientRequestId ?? "",
        }),
      },
    );
  },

  generateColoringLineart(childId: string, idea: string): Promise<ColoringLineartResult> {
    return requestJson<ColoringLineartResult>("/api/magic-canvas/lineart", {
      method: "POST",
      body: JSON.stringify({ child_id: childId, idea: idea.trim() }),
    });
  },

  restyleSticker(
    childId: string,
    stickerId: string,
    style: DrawingStyleKey,
  ): Promise<EarnedSticker> {
    return requestJson<EarnedSticker>(
      `/api/stickers/${encodeURIComponent(childId)}/${encodeURIComponent(stickerId)}/restyle`,
      {
        method: "POST",
        body: JSON.stringify({ style }),
      },
    );
  },

  updateStickerAudio(
    childId: string,
    stickerId: string,
    mediaId: string | null,
  ): Promise<EarnedSticker> {
    return requestJson<EarnedSticker>(
      `/api/stickers/${encodeURIComponent(childId)}/${encodeURIComponent(stickerId)}/audio`,
      {
        method: "PATCH",
        body: JSON.stringify({ media_id: mediaId }),
      },
    );
  },
};

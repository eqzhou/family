import type {
  BedtimePlaylistResponse,
  BedtimeSeries,
  CreateBedtimeTaleReq,
  IllustratedStorybook,
} from "../types/api";
import { requestJson } from "./httpCore.ts";

export const bedtimeApi = {
  listBedtimeSeries(): Promise<{ series: BedtimeSeries[] }> {
    return requestJson<{ series: BedtimeSeries[] }>("/api/bedtime/series");
  },

  getBedtimePlaylist(childId: string): Promise<BedtimePlaylistResponse> {
    return requestJson<BedtimePlaylistResponse>(
      `/api/bedtime/${encodeURIComponent(childId)}/playlist`,
    );
  },

  createBedtimeTale(
    childId: string,
    payload: CreateBedtimeTaleReq,
  ): Promise<{ book: IllustratedStorybook }> {
    return requestJson<{ book: IllustratedStorybook }>(
      `/api/bedtime/${encodeURIComponent(childId)}/tales`,
      {
        method: "POST",
        body: JSON.stringify({
          series_id: payload.series_id,
          child_day_memory: payload.child_day_memory?.trim() ?? "",
          mood: payload.mood ?? "calm",
          language_mode: payload.language_mode ?? "bilingual",
        }),
      },
    );
  },
};

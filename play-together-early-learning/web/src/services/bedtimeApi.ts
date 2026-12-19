import type {
  BedtimePlaylistResponse,
  BedtimeSeries,
  BedtimeSootheTheme,
  CreateBedtimeTaleReq,
  IllustratedStorybook,
  ParentVoicePlayMode,
  UpdateBedtimePreferencesReq,
} from "../types/api";
import { requestJson } from "./httpCore.ts";

export interface BedtimePreferencesDTO {
  child_id: string;
  parent_voice_media_id: string;
  parent_voice_url: string;
  play_parent_voice_mode: ParentVoicePlayMode;
}

export const bedtimeApi = {
  listBedtimeSeries(): Promise<{ series: BedtimeSeries[]; soothe_themes?: BedtimeSootheTheme[] }> {
    return requestJson<{ series: BedtimeSeries[]; soothe_themes?: BedtimeSootheTheme[] }>(
      "/api/bedtime/series",
    );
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
          ...(payload.soothe_theme ? { soothe_theme: payload.soothe_theme } : {}),
          ...(payload.freeform_idea?.trim() ? { freeform_idea: payload.freeform_idea.trim() } : {}),
          ...(payload.generate_cover ? { generate_cover: true } : {}),
        }),
      },
    );
  },

  updateBedtimePreferences(
    childId: string,
    patch: UpdateBedtimePreferencesReq,
  ): Promise<{ preferences: BedtimePreferencesDTO }> {
    return requestJson<{ preferences: BedtimePreferencesDTO }>(
      `/api/bedtime/${encodeURIComponent(childId)}/preferences`,
      {
        method: "PUT",
        body: JSON.stringify(patch),
      },
    );
  },

  deleteBedtimeTale(childId: string, bookId: string): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>(
      `/api/bedtime/${encodeURIComponent(childId)}/tales/${encodeURIComponent(bookId)}`,
      { method: "DELETE" },
    );
  },
};

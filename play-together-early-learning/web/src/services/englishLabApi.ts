import type {
  CustomTheaterReq,
  RoleplayQuickReply,
  RoleplayScenario,
  TheaterCollectionDTO,
} from "../types/theater";
import { requestJson } from "./httpCore.ts";

export const englishLabApi = {
  getTheaterCollection(childId: string): Promise<TheaterCollectionDTO> {
    return requestJson<TheaterCollectionDTO>(
      `/api/theater/${encodeURIComponent(childId)}/collection`,
    );
  },

  createCustomTheater(payload: CustomTheaterReq): Promise<{ scenario: RoleplayScenario }> {
    return requestJson<{ scenario: RoleplayScenario }>("/api/english/roleplay/custom", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getRoleSwapOpening(
    scenarioId: string,
  ): Promise<{ prompt_en: string; quick_replies: RoleplayQuickReply[] }> {
    return requestJson<{ prompt_en: string; quick_replies: RoleplayQuickReply[] }>(
      `/api/english/roleplay/scenarios/${encodeURIComponent(scenarioId)}/role-swap-opening`,
    );
  },
};

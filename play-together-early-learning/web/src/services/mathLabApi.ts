import type { DirectorCard, MasteryRecord, MathProblem } from "../types/api";
import { requestJson } from "./httpCore.ts";

export type MathLabKey = "flash" | "number_line" | "plate_split" | "compare_diff" | "mini_shop";

export const mathLabApi = {
  getMathLabChallenge(
    childId: string,
    lab: MathLabKey,
    difficulty?: 1 | 2 | 3,
    options?: { excludeAnswer?: string; excludeIcon?: string; compareKind?: string },
  ): Promise<MathProblem> {
    const params = new URLSearchParams({ lab });
    if (difficulty !== undefined) params.set("difficulty", String(difficulty));
    if (options?.excludeAnswer) params.set("exclude_answer", options.excludeAnswer);
    if (options?.excludeIcon) params.set("exclude_icon", options.excludeIcon);
    if (options?.compareKind) params.set("compare_kind", options.compareKind);
    return requestJson<MathProblem>(
      `/api/math-labs/${encodeURIComponent(childId)}/challenge?${params.toString()}`,
    );
  },

  recordMathLabPractice(
    childId: string,
    payload: { skillId: string; correct: boolean; attemptNumber?: number; detailNote?: string },
  ): Promise<{ mastery: MasteryRecord }> {
    return requestJson<{ mastery: MasteryRecord }>(
      `/api/math-labs/${encodeURIComponent(childId)}/record`,
      {
        method: "POST",
        body: JSON.stringify({
          skill_id: payload.skillId,
          correct: payload.correct,
          attempt_number: payload.attemptNumber ?? 1,
          detail_note: payload.detailNote ?? "",
        }),
      },
    );
  },

  recordMathLabPracticeSafe(
    childId: string,
    payload: { skillId: string; correct: boolean; attemptNumber?: number; detailNote?: string },
  ): void {
    void this.recordMathLabPractice(childId, payload).catch(() => undefined);
  },

  swapDirectorCard(
    sessionId: string,
    stepId: string,
    payload?: { scene?: string; excludeTitles?: string[] },
  ): Promise<{ director_card: DirectorCard }> {
    return requestJson<{ director_card: DirectorCard }>(
      `/api/sessions/${encodeURIComponent(sessionId)}/steps/${encodeURIComponent(stepId)}/swap`,
      {
        method: "POST",
        body: JSON.stringify({
          scene: payload?.scene ?? "all",
          exclude_titles: payload?.excludeTitles ?? [],
        }),
      },
    );
  },
};

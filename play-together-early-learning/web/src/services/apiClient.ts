import type {
  BootstrapDTO,
  ChildProfile,
  EarnedSticker,
  IllustratedStorybook,
  MasteryRecord,
  MathProblem,
  MissionSession,
  ParentDashboardDTO,
  PrintableSubject,
  PrintableWorksheetDTO,
  RoleplayScenario,
  RoleplayTurnResponse,
  StepSubmissionResult,
  TimeGateState,
  TrainingTrack,
  UpdateChildReq,
  VocabWallItem,
} from "../types/api";
import { adminApi } from "./adminApi.ts";
import { authApi } from "./authApi.ts";
import { bedtimeApi } from "./bedtimeApi.ts";
import { companionApi } from "./companionApi.ts";
import { growthApi } from "./growthApi.ts";
import { requestJson } from "./httpCore.ts";
import { progressApi } from "./progressApi.ts";

export {
  AuthRequiredError,
  LockedGateError,
  RateLimitError,
  notifyAuthRequired,
  notifyRateLimit,
  setAuthRequiredHandler,
  setRateLimitHandler,
  setLockedGateHandler,
} from "./httpCore.ts";

export const apiClient = {
  ...authApi,
  ...adminApi,
  ...bedtimeApi,
  ...companionApi,
  ...growthApi,
  ...progressApi,

  getBootstrap(): Promise<BootstrapDTO> {
    return requestJson<BootstrapDTO>("/api/bootstrap");
  },

  startSession(
    childId: string,
    track: TrainingTrack = "math",
    resume = true,
  ): Promise<MissionSession> {
    return requestJson<MissionSession>("/api/sessions/start", {
      method: "POST",
      body: JSON.stringify({ child_id: childId, track, resume }),
    });
  },

  submitStep(
    sessionId: string,
    stepId: string,
    answer: string,
    attemptNumber: number,
  ): Promise<StepSubmissionResult> {
    return requestJson<StepSubmissionResult>(
      `/api/sessions/${encodeURIComponent(sessionId)}/submit`,
      {
        method: "POST",
        body: JSON.stringify({
          step_id: stepId,
          answer,
          attempt_number: attemptNumber,
        }),
      },
    );
  },

  sendHeartbeat(
    sessionId: string,
    childId: string,
    deltaSeconds: number,
  ): Promise<{ time_gate: TimeGateState }> {
    return requestJson<{ time_gate: TimeGateState }>(
      `/api/sessions/${encodeURIComponent(sessionId)}/heartbeat`,
      {
        method: "POST",
        body: JSON.stringify({ child_id: childId, delta_seconds: deltaSeconds }),
      },
    );
  },

  mintMagicSticker(
    childId: string,
    payload: {
      numberWord?: string;
      colorWord?: string;
      nounWord?: string;
      prepPhrase?: string;
      customIdea?: string;
      sketchDataUrl?: string;
    },
  ): Promise<EarnedSticker> {
    return requestJson<EarnedSticker>("/api/magic-canvas", {
      method: "POST",
      body: JSON.stringify({
        child_id: childId,
        number_word: payload.numberWord ?? "two",
        color_word: payload.colorWord ?? "yellow",
        noun_word: payload.nounWord ?? "duck",
        prep_phrase: payload.prepPhrase ?? "",
        custom_idea: payload.customIdea ?? "",
        sketch_data_url: payload.sketchDataUrl ?? "",
      }),
    });
  },

  listChildStickers(childId: string): Promise<EarnedSticker[]> {
    return requestJson<EarnedSticker[]>(`/api/stickers/${encodeURIComponent(childId)}`);
  },

  deleteChildSticker(childId: string, stickerId: string): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>(
      `/api/stickers/${encodeURIComponent(childId)}/${encodeURIComponent(stickerId)}`,
      { method: "DELETE" },
    );
  },

  generateStorybook(
    childId: string,
    payload: {
      protagonist?: string;
      setting?: string;
      theme?: string;
      customIdea?: string;
    },
  ): Promise<IllustratedStorybook> {
    return requestJson<IllustratedStorybook>("/api/storybooks/generate", {
      method: "POST",
      body: JSON.stringify({
        child_id: childId,
        protagonist: payload.protagonist ?? "",
        setting: payload.setting ?? "",
        theme: payload.theme ?? "",
        custom_idea: payload.customIdea ?? "",
      }),
    });
  },

  listStorybooks(childId: string): Promise<IllustratedStorybook[]> {
    return requestJson<IllustratedStorybook[]>(`/api/storybooks/${encodeURIComponent(childId)}`);
  },

  getStorybookDetail(childId: string, bookId: string): Promise<IllustratedStorybook> {
    return requestJson<IllustratedStorybook>(
      `/api/storybooks/${encodeURIComponent(childId)}/${encodeURIComponent(bookId)}`,
    );
  },

  deleteStorybook(childId: string, bookId: string): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>(
      `/api/storybooks/${encodeURIComponent(childId)}/${encodeURIComponent(bookId)}`,
      { method: "DELETE" },
    );
  },

  repaintStorybookPage(
    childId: string,
    bookId: string,
    pageNumber: number,
    instruction?: string,
  ): Promise<IllustratedStorybook> {
    return requestJson<IllustratedStorybook>(
      `/api/storybooks/${encodeURIComponent(childId)}/${encodeURIComponent(bookId)}/pages/${pageNumber}/repaint`,
      {
        method: "POST",
        body: JSON.stringify({ instruction: instruction?.trim() ?? "" }),
      },
    );
  },

  fillMissingStorybookPages(
    childId: string,
    bookId: string,
    waitForImages = false,
  ): Promise<IllustratedStorybook> {
    return requestJson<IllustratedStorybook>(
      `/api/storybooks/${encodeURIComponent(childId)}/${encodeURIComponent(bookId)}/fill-missing`,
      {
        method: "POST",
        body: JSON.stringify({ wait_for_images: waitForImages }),
      },
    );
  },

  getVocabWall(childId: string): Promise<{ words: VocabWallItem[] }> {
    return requestJson<{ words: VocabWallItem[] }>(`/api/vocab/${encodeURIComponent(childId)}`);
  },

  practiceVocabWord(
    childId: string,
    wordId: string,
  ): Promise<{ mastery: MasteryRecord; practiced_count: number }> {
    return requestJson<{ mastery: MasteryRecord; practiced_count: number }>(
      `/api/vocab/${encodeURIComponent(childId)}/practice`,
      {
        method: "POST",
        body: JSON.stringify({ word_id: wordId }),
      },
    );
  },

  getParentDashboard(): Promise<ParentDashboardDTO> {
    return requestJson<ParentDashboardDTO>("/api/parent/dashboard");
  },

  unlockBonusTime(
    childId: string,
    pin: string,
    bonusSeconds = 300,
  ): Promise<{ unlocked: boolean; time_gate: TimeGateState }> {
    return requestJson<{ unlocked: boolean; time_gate: TimeGateState }>("/api/parent/unlock", {
      method: "POST",
      body: JSON.stringify({
        child_id: childId,
        pin,
        bonus_seconds: bonusSeconds,
      }),
    });
  },

  updateChildProfile(childId: string, patch: UpdateChildReq): Promise<ChildProfile> {
    return requestJson<ChildProfile>(`/api/parent/profile/${encodeURIComponent(childId)}`, {
      method: "PUT",
      body: JSON.stringify(patch),
    });
  },

  getPrintableWorksheet(
    childId: string,
    options?: { seed?: number; subject?: PrintableSubject },
  ): Promise<PrintableWorksheetDTO> {
    const params = new URLSearchParams();
    if (typeof options?.seed === "number") params.set("seed", String(options.seed));
    if (options?.subject) params.set("subject", options.subject);
    const query = params.toString();
    return requestJson<PrintableWorksheetDTO>(
      `/api/printable/${encodeURIComponent(childId)}${query ? `?${query}` : ""}`,
    );
  },

  getMathLabChallenge(
    childId: string,
    lab: "flash" | "number_line" | "plate_split" | "compare_diff" | "mini_shop",
    difficulty: 1 | 2 = 1,
    options?: { excludeAnswer?: string; excludeIcon?: string },
  ): Promise<MathProblem> {
    const params = new URLSearchParams({ lab, difficulty: String(difficulty) });
    if (options?.excludeAnswer) params.set("exclude_answer", options.excludeAnswer);
    if (options?.excludeIcon) params.set("exclude_icon", options.excludeIcon);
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

  listRoleplayScenarios(): Promise<{ scenarios: RoleplayScenario[] }> {
    return requestJson<{ scenarios: RoleplayScenario[] }>("/api/english/roleplay/scenarios");
  },

  submitRoleplayReply(
    childId: string,
    scenarioId: string,
    childUtterance: string,
    options?: {
      actNumber?: number;
      history?: Array<{ role: "host" | "child"; text: string }>;
    },
  ): Promise<{ reply: RoleplayTurnResponse; mastery: MasteryRecord; stars_earned?: number }> {
    return requestJson<{ reply: RoleplayTurnResponse; mastery: MasteryRecord; stars_earned?: number }>(
      `/api/english/${encodeURIComponent(childId)}/roleplay/reply`,
      {
        method: "POST",
        body: JSON.stringify({
          scenario_id: scenarioId,
          child_utterance: childUtterance,
          act_number: options?.actNumber ?? 1,
          history: options?.history ?? [],
        }),
      },
    );
  },

  recordEnglishLabPracticeSafe(
    childId: string,
    payload: { skillId: string; correct: boolean; attemptNumber?: number; detailNote?: string },
  ): void {
    void requestJson<{ mastery: MasteryRecord }>(
      `/api/english/${encodeURIComponent(childId)}/lab/record`,
      {
        method: "POST",
        body: JSON.stringify({
          skill_id: payload.skillId,
          correct: payload.correct,
          attempt_number: payload.attemptNumber ?? 1,
          detail_note: payload.detailNote ?? "",
        }),
      },
    ).catch(() => undefined);
  },
};

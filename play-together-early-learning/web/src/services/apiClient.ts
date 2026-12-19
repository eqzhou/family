import type {
  BootstrapDTO,
  ChildProfile,
  EarnedSticker,
  IllustratedStorybook,
  MasteryRecord,
  MissionSession,
  ParentDashboardDTO,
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
import { drawingApi } from "./drawingApi.ts";
import { englishLabApi } from "./englishLabApi.ts";
import { growthApi } from "./growthApi.ts";
import { requestJson } from "./httpCore.ts";
import { mathLabApi } from "./mathLabApi.ts";
import { outingApi } from "./outingApi.ts";
import { printableApi } from "./printableApi.ts";
import { progressApi } from "./progressApi.ts";
import { storybookApi } from "./storybookApi.ts";
import { w4aApi } from "./w4aApi.ts";

export {
  AuthRequiredError,
  LockedGateError,
  RateLimitError,
  notifyAuthRequired,
  notifyRateLimit,
  setActiveParentPin,
  setAuthRequiredHandler,
  setRateLimitHandler,
  setLockedGateHandler,
} from "./httpCore.ts";

export const apiClient = {
  ...authApi,
  ...adminApi,
  ...bedtimeApi,
  ...companionApi,
  ...drawingApi,
  ...englishLabApi,
  ...growthApi,
  ...mathLabApi,
  ...outingApi,
  ...printableApi,
  ...progressApi,
  ...storybookApi,
  ...w4aApi,

  getBootstrap(): Promise<BootstrapDTO> {
    return requestJson<BootstrapDTO>("/api/bootstrap");
  },

  startSession(
    childId: string,
    track: TrainingTrack = "math",
    resume = true,
    scene = "all",
  ): Promise<MissionSession> {
    return requestJson<MissionSession>("/api/sessions/start", {
      method: "POST",
      body: JSON.stringify({ child_id: childId, track, resume, scene }),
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
      style?: string;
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
        ...(payload.style ? { style: payload.style } : {}),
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
      artStyleKey?: string;
      pageCount?: 4 | 6 | 8;
      includeChildProfile?: boolean;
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
        ...(payload.artStyleKey ? { art_style_key: payload.artStyleKey } : {}),
        ...(payload.pageCount ? { page_count: payload.pageCount } : {}),
        ...(payload.includeChildProfile ? { include_child_profile: true } : {}),
      }),
    });
  },

  listStorybooks(
    childId: string,
    kind?: "all" | "storybook" | "bedtime",
  ): Promise<IllustratedStorybook[]> {
    const query = kind && kind !== "all" ? `?kind=${encodeURIComponent(kind)}` : "";
    return requestJson<IllustratedStorybook[]>(
      `/api/storybooks/${encodeURIComponent(childId)}${query}`,
    );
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
      priorChoices?: string[];
      roleSwap?: boolean;
      collectedProps?: string[];
      customScenario?: RoleplayScenario | null;
    },
  ): Promise<{
    reply: RoleplayTurnResponse;
    mastery: MasteryRecord;
    stars_earned?: number;
    collection?: import("../types/theater").TheaterCollectionDTO | null;
  }> {
    return requestJson(
      `/api/english/${encodeURIComponent(childId)}/roleplay/reply`,
      {
        method: "POST",
        body: JSON.stringify({
          scenario_id: scenarioId,
          child_utterance: childUtterance,
          act_number: options?.actNumber ?? 1,
          history: options?.history ?? [],
          prior_choices: options?.priorChoices ?? [],
          role_swap: options?.roleSwap ?? false,
          collected_props: options?.collectedProps ?? [],
          custom_scenario: options?.customScenario ?? undefined,
        }),
      },
    );
  },

  recordEnglishLabPractice(
    childId: string,
    payload: { skillId: string; correct: boolean; attemptNumber?: number; detailNote?: string },
  ): Promise<{ mastery: MasteryRecord }> {
    return requestJson<{ mastery: MasteryRecord }>(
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
    );
  },

  recordEnglishLabPracticeSafe(
    childId: string,
    payload: { skillId: string; correct: boolean; attemptNumber?: number; detailNote?: string },
  ): void {
    void this.recordEnglishLabPractice(childId, payload).catch(() => undefined);
  },
};

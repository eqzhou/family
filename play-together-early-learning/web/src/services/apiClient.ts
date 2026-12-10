import type {
  AgeInteractionMode,
  AuthResponseDTO,
  AuthStatusDTO,
  BootstrapDTO,
  ChildProfile,
  CreateChildReq,
  CreateInviteReq,
  EarnedSticker,
  IllustratedStorybook,
  InviteCode,
  LoginReq,
  MasteryRecord,
  MathProblem,
  MissionSession,
  ParentDashboardDTO,
  PrintableWorksheetDTO,
  PublicUser,
  QuotaErrorBody,
  RegisterReq,
  RoleplayScenario,
  RoleplayTurnResponse,
  StepSubmissionResult,
  TimeGateState,
  TrainingTrack,
  UserDailyQuota,
  VocabWallItem,
} from "../types/api";

export class AuthRequiredError extends Error {
  constructor(message = "需要输入家庭访问口令") {
    super(message);
  }
}

export class LockedGateError extends Error {
  public readonly gate: TimeGateState;
  constructor(gate: TimeGateState) {
    super(gate.message);
    this.gate = gate;
  }
}

let authRequiredHandler: (() => void) | null = null;

export function setAuthRequiredHandler(handler: (() => void) | null): void {
  authRequiredHandler = handler;
}

/**
 * Invoked when a protected request receives 401, so callers can pull the
 * user back to the login gate (session expired / revoked / cleared).
 */
export function notifyAuthRequired(): void {
  authRequiredHandler?.();
}

let rateLimitHandler: ((message: string) => void) | null = null;

export function setRateLimitHandler(handler: ((message: string) => void) | null): void {
  rateLimitHandler = handler;
}

/** Surfaces a 429 business/rate-limit message to the UI layer. */
export function notifyRateLimit(message: string): void {
  rateLimitHandler?.(message);
}

export class RateLimitError extends Error {
  public readonly code: string | null;
  public readonly retryAfterSeconds: number | null;
  public readonly quota: UserDailyQuota | null;

  constructor(
    message: string,
    code: string | null = null,
    retryAfterSeconds: number | null = null,
    quota: UserDailyQuota | null = null,
  ) {
    super(message);
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
    this.quota = quota;
  }
}

function isQuotaErrorBody(value: unknown): value is QuotaErrorBody {
  if (!value || typeof value !== "object") return false;
  const body = value as Record<string, unknown>;
  return typeof body.detail === "string";
}

async function parseErrorBody(response: Response): Promise<QuotaErrorBody> {
  try {
    const body: unknown = await response.json();
    if (isQuotaErrorBody(body)) return body;
  } catch {
    // Non-JSON error body; fall back to the status-based detail below.
  }
  return { detail: `接口请求失败 (${response.status})` };
}

function requestJsonHeaders(init?: RequestInit): HeadersInit {
  // Every request (including the native TTS/STT fetches) must carry
  // X-Requested-With: fetch to satisfy the backend CSRF contract.
  const headers: Record<string, string> = { "X-Requested-With": "fetch" };
  const method = init?.method ?? "GET";
  if (method !== "GET" && method !== "HEAD") {
    headers["Content-Type"] = "application/json";
  }
  return { ...headers, ...(init?.headers as Record<string, string> | undefined) };
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: requestJsonHeaders(init),
  });
  if (response.status === 423) {
    const body = (await response.json()) as { detail: TimeGateState };
    throw new LockedGateError(body.detail);
  }
  if (response.status === 429) {
    const errBody = await parseErrorBody(response);
    throw new RateLimitError(
      errBody.detail,
      typeof errBody.code === "string" ? errBody.code : null,
      typeof errBody.retry_after_seconds === "number" ? errBody.retry_after_seconds : null,
      errBody.quota ?? null,
    );
  }
  if (!response.ok) {
    let detail = `接口请求失败 (${response.status})`;
    try {
      const errBody = (await response.json()) as { detail?: unknown };
      if (typeof errBody.detail === "string" && errBody.detail) {
        detail = errBody.detail;
      }
    } catch {
      // ignore non-json error body
    }
    if (response.status === 401) {
      // Login failures are plain 401s with a readable detail; they must not
      // trigger the global "session required" handler.
      if (!url.includes("/api/auth/login")) {
        authRequiredHandler?.();
        throw new AuthRequiredError(detail);
      }
      throw new Error(detail);
    }
    throw new Error(detail);
  }
  return (await response.json()) as T;
}

export const apiClient = {
  getAuthStatus(): Promise<AuthStatusDTO> {
    return requestJson<AuthStatusDTO>("/api/auth/status");
  },

  registerAccount(req: RegisterReq): Promise<AuthResponseDTO> {
    return requestJson<AuthResponseDTO>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(req),
    });
  },

  loginAccount(req: LoginReq): Promise<AuthResponseDTO> {
    return requestJson<AuthResponseDTO>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(req),
    });
  },

  logoutAccount(): Promise<{ authenticated: boolean }> {
    return requestJson<{ authenticated: boolean }>("/api/auth/logout", {
      method: "POST",
      body: JSON.stringify({}),
    });
  },

  getMe(): Promise<{ user: PublicUser; quota: UserDailyQuota }> {
    return requestJson<{ user: PublicUser; quota: UserDailyQuota }>("/api/auth/me");
  },

  listInvites(): Promise<{ invites: InviteCode[]; env_invite_configured: boolean }> {
    return requestJson<{ invites: InviteCode[]; env_invite_configured: boolean }>(
      "/api/admin/invites",
    );
  },

  createInvite(req: CreateInviteReq): Promise<{ invite: InviteCode }> {
    return requestJson<{ invite: InviteCode }>("/api/admin/invites", {
      method: "POST",
      body: JSON.stringify(req),
    });
  },

  revokeInvite(inviteId: string): Promise<{ revoked: true; id: string }> {
    return requestJson<{ revoked: true; id: string }>(`/api/admin/invites/${encodeURIComponent(inviteId)}`, {
      method: "DELETE",
    });
  },

  createChild(req: CreateChildReq): Promise<ChildProfile> {
    return requestJson<ChildProfile>("/api/parent/children", {
      method: "POST",
      body: JSON.stringify(req),
    });
  },

  deleteChild(childId: string): Promise<{ deleted: true; child_id: string }> {
    return requestJson<{ deleted: true; child_id: string }>(`/api/parent/children/${encodeURIComponent(childId)}`, {
      method: "DELETE",
    });
  },

  getBootstrap(): Promise<BootstrapDTO> {
    return requestJson<BootstrapDTO>("/api/bootstrap");
  },

  startSession(childId: string, track: TrainingTrack = "math"): Promise<MissionSession> {
    return requestJson<MissionSession>("/api/sessions/start", {
      method: "POST",
      body: JSON.stringify({ child_id: childId, track }),
    });
  },

  submitStep(
    sessionId: string,
    stepId: string,
    answer: string,
    attemptNumber: number,
  ): Promise<StepSubmissionResult> {
    return requestJson<StepSubmissionResult>(`/api/sessions/${sessionId}/submit`, {
      method: "POST",
      body: JSON.stringify({
        step_id: stepId,
        answer,
        attempt_number: attemptNumber,
      }),
    });
  },

  sendHeartbeat(
    sessionId: string,
    childId: string,
    deltaSeconds: number,
  ): Promise<{ time_gate: TimeGateState }> {
    return requestJson<{ time_gate: TimeGateState }>(`/api/sessions/${sessionId}/heartbeat`, {
      method: "POST",
      body: JSON.stringify({ child_id: childId, delta_seconds: deltaSeconds }),
    });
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
    return requestJson<EarnedSticker[]>(`/api/stickers/${childId}`);
  },

  deleteChildSticker(childId: string, stickerId: string): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>(`/api/stickers/${childId}/${stickerId}`, {
      method: "DELETE",
    });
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
    return requestJson<IllustratedStorybook[]>(`/api/storybooks/${childId}`);
  },

  getStorybookDetail(childId: string, bookId: string): Promise<IllustratedStorybook> {
    return requestJson<IllustratedStorybook>(`/api/storybooks/${childId}/${bookId}`);
  },

  deleteStorybook(childId: string, bookId: string): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>(`/api/storybooks/${childId}/${bookId}`, {
      method: "DELETE",
    });
  },

  repaintStorybookPage(
    childId: string,
    bookId: string,
    pageNumber: number,
  ): Promise<IllustratedStorybook> {
    return requestJson<IllustratedStorybook>(
      `/api/storybooks/${childId}/${bookId}/pages/${pageNumber}/repaint`,
      { method: "POST" },
    );
  },

  getVocabWall(childId: string): Promise<{ words: VocabWallItem[] }> {
    return requestJson<{ words: VocabWallItem[] }>(`/api/vocab/${childId}`);
  },

  practiceVocabWord(childId: string, wordId: string): Promise<{ mastery: MasteryRecord; practiced_count: number }> {
    return requestJson<{ mastery: MasteryRecord; practiced_count: number }>(`/api/vocab/${childId}/practice`, {
      method: "POST",
      body: JSON.stringify({ word_id: wordId }),
    });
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

  updateChildProfile(
    childId: string,
    patch: {
      mode?: AgeInteractionMode;
      interests?: string[];
      daily_limit_seconds?: number;
      math_stage?: string;
      english_stage?: string;
    },
  ): Promise<ChildProfile> {
    return requestJson<ChildProfile>(`/api/parent/profile/${childId}`, {
      method: "PUT",
      body: JSON.stringify(patch),
    });
  },

  getPrintableWorksheet(childId: string): Promise<PrintableWorksheetDTO> {
    return requestJson<PrintableWorksheetDTO>(`/api/printable/${childId}`);
  },

  getMathLabChallenge(
    childId: string,
    lab: "flash" | "number_line" | "plate_split" | "compare_diff" | "mini_shop",
    difficulty: 1 | 2 = 1,
  ): Promise<MathProblem> {
    return requestJson<MathProblem>(
      `/api/math-labs/${childId}/challenge?lab=${lab}&difficulty=${difficulty}`,
    );
  },

  recordMathLabPractice(
    childId: string,
    payload: { skillId: string; correct: boolean; attemptNumber?: number; detailNote?: string },
  ): Promise<{ mastery: MasteryRecord }> {
    return requestJson<{ mastery: MasteryRecord }>(`/api/math-labs/${childId}/record`, {
      method: "POST",
      body: JSON.stringify({
        skill_id: payload.skillId,
        correct: payload.correct,
        attempt_number: payload.attemptNumber ?? 1,
        detail_note: payload.detailNote ?? "",
      }),
    });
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
  ): Promise<{ reply: RoleplayTurnResponse; mastery: MasteryRecord }> {
    return requestJson<{ reply: RoleplayTurnResponse; mastery: MasteryRecord }>(
      `/api/english/${childId}/roleplay/reply`,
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
    void requestJson<{ mastery: MasteryRecord }>(`/api/english/${childId}/lab/record`, {
      method: "POST",
      body: JSON.stringify({
        skill_id: payload.skillId,
        correct: payload.correct,
        attempt_number: payload.attemptNumber ?? 1,
        detail_note: payload.detailNote ?? "",
      }),
    }).catch(() => undefined);
  },
};

import type { QuotaErrorBody, TimeGateState, UserDailyQuota } from "../types/api";

export class AuthRequiredError extends Error {
  constructor(message = "请先登录账号") {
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

let authRequiredHandler: (() => void) | null = null;
let rateLimitHandler: ((message: string) => void) | null = null;
let lockedGateHandler: ((gate: TimeGateState) => void) | null = null;
let activeParentPin = "";

export function setActiveParentPin(pin: string): void {
  activeParentPin = pin.trim();
}

export function getActiveParentPin(): string {
  return activeParentPin;
}

export function setLockedGateHandler(handler: ((gate: TimeGateState) => void) | null): void {
  lockedGateHandler = handler;
}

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

export function setRateLimitHandler(handler: ((message: string) => void) | null): void {
  rateLimitHandler = handler;
}

/** Surfaces a 429 business/rate-limit message to the UI layer. */
export function notifyRateLimit(message: string): void {
  rateLimitHandler?.(message);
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
  const headers = new Headers(init?.headers);
  headers.set("X-Requested-With", "fetch");
  if (activeParentPin && !headers.has("X-Parent-Pin")) {
    headers.set("X-Parent-Pin", activeParentPin);
  }
  const method = (init?.method ?? "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    headers.set("Content-Type", "application/json");
  }
  return headers;
}

export async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const onLockedGate = lockedGateHandler;
  const response = await fetch(url, {
    credentials: "same-origin",
    ...init,
    headers: requestJsonHeaders(init),
  });
  if (response.status === 423) {
    const body = (await response.json()) as { detail: TimeGateState };
    onLockedGate?.(body.detail);
    throw new LockedGateError(body.detail);
  }
  if (response.status === 429) {
    const errBody = await parseErrorBody(response);
    if (!url.includes("/api/auth/")) {
      notifyRateLimit(errBody.detail);
    }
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
      // Login and logout responses are handled directly by the auth controller;
      // they must not trigger the global "session required" redirect handler.
      if (!url.includes("/api/auth/login") && !url.includes("/api/auth/logout")) {
        authRequiredHandler?.();
        throw new AuthRequiredError(detail);
      }
      throw new Error(detail);
    }
    throw new Error(detail);
  }
  return (await response.json()) as T;
}

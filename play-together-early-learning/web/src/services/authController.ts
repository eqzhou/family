import { AuthRequiredError } from "./httpCore.ts";
import type {
  AuthResponseDTO,
  AuthStatusDTO,
  LoginReq,
  PublicUser,
  RegisterReq,
  UserDailyQuota,
} from "../types/api";

export const DEFAULT_LOGOUT_ERROR =
  "退出失败，服务器会话可能尚未吊销，请检查网络后重试";

export interface AuthApiPort {
  getAuthStatus: () => Promise<AuthStatusDTO>;
  loginAccount: (req: LoginReq) => Promise<AuthResponseDTO>;
  registerAccount: (req: RegisterReq) => Promise<AuthResponseDTO>;
  logoutAccount: () => Promise<{ authenticated: boolean }>;
  getMe: () => Promise<{ user: PublicUser; quota: UserDailyQuota }>;
}

export interface AuthControllerDeps {
  api: AuthApiPort;
  onApplyUserScope: (userId: string) => void;
  onStopMedia: () => void;
  onClearAudioCache: () => void;
  onClearUserCaches: () => void;
  isAuthRequiredError?: (err: unknown) => boolean;
}

export interface AuthState {
  readonly user: PublicUser | null;
  readonly quota: UserDailyQuota | null;
  readonly authStatus: AuthStatusDTO | null;
  readonly loading: boolean;
  readonly rateLimitMessage: string | null;
  readonly logoutPending: boolean;
  readonly logoutError: string | null;
}

export interface AuthController {
  updateUser: (user: PublicUser) => void;
  getState: () => AuthState;
  getEpoch: () => number;
  subscribe: (listener: () => void) => () => void;
  clearRateLimitMessage: () => void;
  clearLogoutError: () => void;
  notifyRateLimit: (message: string) => void;
  handleAuthRequired: () => void;
  refreshAuth: () => Promise<void>;
  login: (username: string, password: string) => Promise<PublicUser | null>;
  register: (req: RegisterReq) => Promise<PublicUser | null>;
  logout: () => Promise<boolean>;
}

function unauthStatus(
  prev: AuthStatusDTO | null,
  hasUsersFallback: boolean,
  inviteFallback: boolean,
): AuthStatusDTO {
  return {
    required: prev?.required ?? true,
    authenticated: false,
    hasUsers: prev?.hasUsers ?? hasUsersFallback,
    inviteRequired: prev?.inviteRequired ?? inviteFallback,
    bootstrapBlocked: prev?.bootstrapBlocked ?? false,
    user: null,
  };
}

function formatLogoutError(err?: unknown): string {
  if (err instanceof Error && err.message.trim()) {
    return `${DEFAULT_LOGOUT_ERROR}（${err.message.trim()}）`;
  }
  return DEFAULT_LOGOUT_ERROR;
}

export function createAuthController(deps: AuthControllerDeps): AuthController {
  const isAuthError =
    deps.isAuthRequiredError ?? ((err: unknown): boolean => err instanceof AuthRequiredError);

  let authEpoch = 0;
  let inFlightLogout: { epoch: number; promise: Promise<boolean> } | null = null;
  const listeners = new Set<() => void>();
  let state: AuthState = {
    user: null,
    quota: null,
    authStatus: null,
    loading: true,
    rateLimitMessage: null,
    logoutPending: false,
    logoutError: null,
  };

  const nextEpoch = (): number => {
    authEpoch += 1;
    return authEpoch;
  };
  const isCurrent = (epoch: number): boolean => epoch === authEpoch;

  const updateState = (patch: Partial<AuthState>): void => {
    const next: AuthState = { ...state, ...patch };
    const changed = (Object.keys(patch) as Array<keyof AuthState>).some(
      (key) => next[key] !== state[key],
    );
    if (!changed) return;
    state = next;
    listeners.forEach((listener) => listener());
  };

  const applyAuthenticated = (
    user: PublicUser,
    quota: UserDailyQuota | null,
    authStatus: AuthStatusDTO,
    clearRateLimit = false,
  ): void => {
    deps.onApplyUserScope(user.id);
    updateState({
      user,
      quota,
      authStatus,
      logoutPending: false,
      logoutError: null,
      ...(clearRateLimit ? { rateLimitMessage: null } : {}),
    });
  };

  const applyUnauthenticated = (
    authStatus: AuthStatusDTO,
    options?: { clearRateLimit?: boolean; clearLoading?: boolean },
  ): void => {
    deps.onApplyUserScope("");
    updateState({
      user: null,
      quota: null,
      authStatus,
      logoutPending: false,
      logoutError: null,
      ...(options?.clearRateLimit ? { rateLimitMessage: null } : {}),
      ...(options?.clearLoading ? { loading: false } : {}),
    });
  };

  const dropSessionOn401 = (status: AuthStatusDTO, clearLoading = false): void => {
    deps.onStopMedia();
    deps.onClearAudioCache();
    applyUnauthenticated(
      { ...status, authenticated: false, user: null },
      { clearRateLimit: true, clearLoading },
    );
  };

  const syncUnauthenticatedStatus = async (epoch: number): Promise<void> => {
    try {
      const status = await deps.api.getAuthStatus();
      if (!isCurrent(epoch)) return;
      updateState({
        authStatus: {
          required: status.required,
          authenticated: false,
          hasUsers: status.hasUsers,
          inviteRequired: status.inviteRequired,
          bootstrapBlocked: Boolean(status.bootstrapBlocked),
          user: null,
        },
      });
    } catch {
      // Fallback unauthenticated status was already applied synchronously on 401.
    }
  };

  const authenticate = async (
    request: () => Promise<AuthResponseDTO>,
    inviteRequired: boolean,
  ): Promise<PublicUser | null> => {
    const epoch = nextEpoch();
    updateState({ loading: false, logoutPending: false, logoutError: null });
    const res = await request();
    if (!isCurrent(epoch)) return null;
    if (!res.authenticated || !res.user) {
      throw new Error("登录状态异常，请重新登录");
    }

    const nextStatus: AuthStatusDTO = {
      required: true,
      authenticated: true,
      hasUsers: true,
      inviteRequired,
      bootstrapBlocked: false,
      user: res.user,
    };
    applyAuthenticated(res.user, null, nextStatus, true);

    try {
      const me = await deps.api.getMe();
      if (!isCurrent(epoch)) return null;
      applyAuthenticated(me.user, me.quota, { ...nextStatus, user: me.user });
      return me.user;
    } catch (err: unknown) {
      if (!isCurrent(epoch)) return null;
      if (isAuthError(err)) {
        dropSessionOn401(nextStatus, true);
        return null;
      }
      // Quota lookup is optional when failure is not 401.
      return res.user;
    }
  };

  const refreshAuth = async (): Promise<void> => {
    const epoch = nextEpoch();
    updateState({ loading: true, logoutPending: false, logoutError: null });
    try {
      const status = await deps.api.getAuthStatus();
      if (!isCurrent(epoch)) return;
      if (!status.authenticated || !status.user) {
        applyUnauthenticated(status);
        return;
      }

      try {
        const me = await deps.api.getMe();
        if (!isCurrent(epoch)) return;
        applyAuthenticated(me.user, me.quota, { ...status, authenticated: true, user: me.user });
      } catch (err: unknown) {
        if (!isCurrent(epoch)) return;
        if (isAuthError(err)) {
          dropSessionOn401(status);
          return;
        }
        // Non-401 error: status confirmed the user; quota is optional.
        applyAuthenticated(status.user, null, status);
      }
    } catch {
      if (!isCurrent(epoch)) return;
      applyUnauthenticated(unauthStatus(null, true, true));
    } finally {
      if (isCurrent(epoch)) updateState({ loading: false });
    }
  };

  const runLogout = async (epoch: number): Promise<boolean> => {
    deps.onStopMedia();
    updateState({ loading: false, logoutPending: true, logoutError: null });

    let logoutRes: { authenticated: boolean };
    try {
      logoutRes = await deps.api.logoutAccount();
    } catch (err: unknown) {
      if (!isCurrent(epoch)) return false;
      updateState({ logoutPending: false, logoutError: formatLogoutError(err) });
      return false;
    }

    if (!isCurrent(epoch)) return false;
    if (logoutRes.authenticated !== false) {
      updateState({ logoutPending: false, logoutError: DEFAULT_LOGOUT_ERROR });
      return false;
    }

    let verifiedStatus: AuthStatusDTO | null = null;
    try {
      verifiedStatus = await deps.api.getAuthStatus();
    } catch {
      // POST /api/auth/logout already explicitly confirmed authenticated === false.
      verifiedStatus = null;
    }

    if (!isCurrent(epoch)) return false;
    if (verifiedStatus?.authenticated) {
      updateState({
        authStatus: verifiedStatus,
        logoutPending: false,
        logoutError: DEFAULT_LOGOUT_ERROR,
      });
      return false;
    }

    // Server confirmed revocation (authenticated === false): clear caches before resetting scope.
    deps.onStopMedia();
    deps.onClearUserCaches();
    const finalStatus = verifiedStatus ?? unauthStatus(state.authStatus, true, true);
    applyUnauthenticated(finalStatus, { clearRateLimit: true, clearLoading: true });
    return true;
  };

  const logout = (): Promise<boolean> => {
    if (inFlightLogout && isCurrent(inFlightLogout.epoch)) {
      return inFlightLogout.promise;
    }
    const epoch = nextEpoch();
    const promise = runLogout(epoch).finally(() => {
      if (inFlightLogout?.epoch === epoch) inFlightLogout = null;
    });
    inFlightLogout = { epoch, promise };
    return promise;
  };

  const handleAuthRequired = (): void => {
    // Do not let an unrelated 401 mask or short-circuit an in-flight logout verification.
    if (state.logoutPending) return;
    const epoch = nextEpoch();
    dropSessionOn401(unauthStatus(state.authStatus, true, true), true);
    void syncUnauthenticatedStatus(epoch);
  };

  return {
    getState: () => state,
    getEpoch: () => authEpoch,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    clearRateLimitMessage: () => updateState({ rateLimitMessage: null }),
    clearLogoutError: () => {
      if (!state.logoutPending) updateState({ logoutError: null });
    },
    notifyRateLimit: (message: string) => updateState({ rateLimitMessage: message }),
    handleAuthRequired,
    refreshAuth,
    updateUser: (user) => {
      if (state.user?.id === user.id) updateState({ user, authStatus: state.authStatus ? { ...state.authStatus, user } : null });
    },
    login: (username, password) =>
      authenticate(
        () => deps.api.loginAccount({ username, password }),
        state.authStatus?.inviteRequired ?? true,
      ),
    register: (req) => authenticate(() => deps.api.registerAccount(req), true),
    logout,
  };
}

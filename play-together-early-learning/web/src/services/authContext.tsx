import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
} from "react";
import { apiClient, setAuthRequiredHandler, setRateLimitHandler } from "./apiClient";
import { stopSpeaking } from "../speech/speechBridge";
import { clearAudioBlobCache } from "../speech/speechPlayback";
import { clearForestTheaterCompleted } from "./theaterStorage.ts";
import { clearStorybookDraft } from "./storybookDraft.ts";
import { setCurrentUserId } from "./userScope.ts";
import type { AuthStatusDTO, PublicUser, RegisterReq, UserDailyQuota } from "../types/api";

export interface AuthContextValue {
  user: PublicUser | null;
  quota: UserDailyQuota | null;
  authStatus: AuthStatusDTO | null;
  loading: boolean;
  rateLimitMessage: string | null;
  clearRateLimitMessage: () => void;
  refreshAuth: () => Promise<void>;
  login: (username: string, password: string) => Promise<PublicUser | null>;
  register: (req: RegisterReq) => Promise<PublicUser | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactElement }): ReactElement {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [quota, setQuota] = useState<UserDailyQuota | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [rateLimitMessage, setRateLimitMessage] = useState<string | null>(null);

  const clearRateLimitMessage = useCallback(() => {
    setRateLimitMessage(null);
  }, []);

  const applyUser = useCallback((nextUser: PublicUser | null, nextQuota: UserDailyQuota | null) => {
    setUser(nextUser);
    setQuota(nextQuota);
    setCurrentUserId(nextUser ? nextUser.id : "");
  }, []);

  const syncAuthStatus = useCallback(async (): Promise<AuthStatusDTO | null> => {
    try {
      const status = await apiClient.getAuthStatus();
      setAuthStatus(status);
      return status;
    } catch {
      return null;
    }
  }, []);

  const refreshAuth = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const status = await apiClient.getAuthStatus();
      setAuthStatus(status);
      if (!status.authenticated || !status.user) {
        applyUser(null, null);
        return;
      }
      try {
        const me = await apiClient.getMe();
        applyUser(me.user, me.quota);
      } catch {
        // The user is known from the status payload; quota is optional.
        applyUser(status.user, null);
      }
    } catch {
      // The session is gone or unreadable; fall back to the login gate.
      setAuthStatus({
        required: true,
        authenticated: false,
        hasUsers: false,
        inviteRequired: false,
        user: null,
      });
      applyUser(null, null);
    } finally {
      setLoading(false);
    }
  }, [applyUser]);

  const login = useCallback(
    async (username: string, password: string): Promise<PublicUser | null> => {
      const res = await apiClient.loginAccount({ username, password });
      setRateLimitMessage(null);
      setAuthStatus((prev) => ({
        required: true,
        authenticated: true,
        hasUsers: true,
        inviteRequired: prev?.inviteRequired ?? true,
        user: res.user,
      }));
      applyUser(res.user, null);
      try {
        const me = await apiClient.getMe();
        applyUser(me.user, me.quota);
      } catch {
        // Quota is optional; the user can still enter the workshop.
      }
      return res.user;
    },
    [applyUser],
  );

  const register = useCallback(
    async (req: RegisterReq): Promise<PublicUser | null> => {
      const res = await apiClient.registerAccount(req);
      setRateLimitMessage(null);
      setAuthStatus({
        required: true,
        authenticated: true,
        hasUsers: true,
        inviteRequired: true,
        user: res.user,
      });
      applyUser(res.user, null);
      try {
        const me = await apiClient.getMe();
        applyUser(me.user, me.quota);
      } catch {
        // Quota is optional; the user can still enter the workshop.
      }
      return res.user;
    },
    [applyUser],
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await apiClient.logoutAccount();
    } catch {
      // Best effort: local cleanup below still applies.
    }
    stopSpeaking();
    clearAudioBlobCache();
    // Clean local per-user state and drafts so the next account starts fresh.
    clearStorybookDraft();
    clearForestTheaterCompleted();
    setRateLimitMessage(null);
    applyUser(null, null);
    const latest = await syncAuthStatus();
    if (!latest) {
      setAuthStatus((prev) => ({
        required: true,
        authenticated: false,
        hasUsers: prev?.hasUsers ?? true,
        inviteRequired: prev?.inviteRequired ?? true,
        user: null,
      }));
    }
  }, [applyUser, syncAuthStatus]);

  useEffect(() => {
    setAuthRequiredHandler(() => {
      // A protected request hit 401: pull back to the login gate.
      stopSpeaking();
      clearAudioBlobCache();
      setRateLimitMessage(null);
      applyUser(null, null);
      void syncAuthStatus();
    });
    setRateLimitHandler((message: string) => {
      setRateLimitMessage(message);
    });
    return () => {
      setAuthRequiredHandler(null);
      setRateLimitHandler(null);
    };
  }, [applyUser, syncAuthStatus]);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      quota,
      authStatus,
      loading,
      rateLimitMessage,
      clearRateLimitMessage,
      refreshAuth,
      login,
      register,
      logout,
    }),
    [
      user,
      quota,
      authStatus,
      loading,
      rateLimitMessage,
      clearRateLimitMessage,
      refreshAuth,
      login,
      register,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}

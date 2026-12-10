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
import { clearForestTheaterCompleted } from "./useForestTheater.ts";
import { clearStorybookDraft } from "./storybookDraft.ts";
import { setCurrentUserId } from "./userScope.ts";
import type { AuthStatusDTO, PublicUser, RegisterReq, UserDailyQuota } from "../types/api";

export interface AuthContextValue {
  user: PublicUser | null;
  quota: UserDailyQuota | null;
  authStatus: AuthStatusDTO | null;
  loading: boolean;
  rateLimitMessage: string | null;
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

  const applyUser = useCallback((nextUser: PublicUser | null, nextQuota: UserDailyQuota | null) => {
    setUser(nextUser);
    setQuota(nextQuota);
    setCurrentUserId(nextUser ? nextUser.id : "");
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
    // Clean local per-user state and drafts so the next account starts fresh.
    clearStorybookDraft();
    clearForestTheaterCompleted();
    applyUser(null, null);
  }, [applyUser]);

  useEffect(() => {
    setAuthRequiredHandler(() => {
      // A protected request hit 401: pull back to the login gate.
      stopSpeaking();
      applyUser(null, null);
    });
    setRateLimitHandler((message: string) => {
      setRateLimitMessage(message);
    });
    return () => {
      setAuthRequiredHandler(null);
      setRateLimitHandler(null);
    };
  }, [applyUser]);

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
      refreshAuth,
      login,
      register,
      logout,
    }),
    [user, quota, authStatus, loading, rateLimitMessage, refreshAuth, login, register, logout],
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

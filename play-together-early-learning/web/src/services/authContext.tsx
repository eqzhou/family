import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactElement,
} from "react";
import { apiClient, setAuthRequiredHandler, setRateLimitHandler } from "./apiClient";
import { createAuthController, type AuthController } from "./authController.ts";
import { stopSpeaking } from "../speech/speechBridge";
import { clearAudioBlobCache } from "../speech/speechPlayback";
import { clearPwaUserCaches } from "./pwaCache.ts";
import { clearForestTheaterCompleted } from "./theaterStorage.ts";
import { clearStorybookDraft } from "./storybookDraft.ts";
import { setCurrentUserId } from "./userScope.ts";
import type { AuthStatusDTO, PublicUser, RegisterReq, UserDailyQuota } from "../types/api";

export interface AuthContextValue {
  updateUser: (user: PublicUser) => void;
  user: PublicUser | null;
  quota: UserDailyQuota | null;
  authStatus: AuthStatusDTO | null;
  loading: boolean;
  rateLimitMessage: string | null;
  logoutPending: boolean;
  logoutError: string | null;
  clearRateLimitMessage: () => void;
  clearLogoutError: () => void;
  refreshAuth: () => Promise<void>;
  login: (username: string, password: string) => Promise<PublicUser | null>;
  register: (req: RegisterReq) => Promise<PublicUser | null>;
  logout: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactElement }): ReactElement {
  const controllerRef = useRef<AuthController | null>(null);
  if (controllerRef.current === null) {
    controllerRef.current = createAuthController({
      api: apiClient,
      onApplyUserScope: setCurrentUserId,
      onStopMedia: stopSpeaking,
      onClearAudioCache: clearAudioBlobCache,
      onClearUserCaches: () => {
        clearAudioBlobCache();
        clearStorybookDraft();
        clearForestTheaterCompleted();
        void clearPwaUserCaches();
      },
    });
  }
  const controller = controllerRef.current;

  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );

  useEffect(() => {
    setAuthRequiredHandler(controller.handleAuthRequired);
    setRateLimitHandler(controller.notifyRateLimit);
    return () => {
      setAuthRequiredHandler(null);
      setRateLimitHandler(null);
    };
  }, [controller]);

  useEffect(() => {
    void controller.refreshAuth();
  }, [controller]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: snapshot.user,
      quota: snapshot.quota,
      authStatus: snapshot.authStatus,
      loading: snapshot.loading,
      rateLimitMessage: snapshot.rateLimitMessage,
      logoutPending: snapshot.logoutPending,
      logoutError: snapshot.logoutError,
      clearRateLimitMessage: controller.clearRateLimitMessage,
      clearLogoutError: controller.clearLogoutError,
      refreshAuth: controller.refreshAuth,
      updateUser: controller.updateUser,
      login: controller.login,
      register: controller.register,
      logout: controller.logout,
    }),
    [snapshot, controller],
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

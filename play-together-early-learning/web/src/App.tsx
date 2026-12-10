import { type ReactElement, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { StudioChoice } from "./data/studioCatalog";
import {
  BrotherDirectorView,
  ChildSubjectHub,
  ForestTheaterView,
  MagicDrawingBookView,
  NumberSenseLabView,
  ParentConsoleView,
  PhonicsLabView,
  prefetchHubAndTopStudios,
  PrintableWorksheetView,
  SisterExplorerView,
  SpatialTimeLabView,
  StorybookStudioView,
  ToddlerEnglishView,
  ToddlerPlaygroundView,
  VocabWallView,
} from "./routes/lazyViews";
import { apiClient, AuthRequiredError } from "./services/apiClient";
import { AuthProvider, useAuth } from "./services/authContext";
import { stopSpeaking } from "./speech/speechBridge";
import type { AgeInteractionMode, BootstrapDTO, ChildProfile } from "./types/api";
import { AuthGateView } from "./views/AuthGateView";
import { HomeLandingView } from "./views/HomeLandingView";
import { InlineRetryCard } from "./visualizers/InlineRetryCard";
import { LogoutGuardCard } from "./visualizers/LogoutGuardCard";
import { ChunkErrorBoundary } from "./visualizers/ChunkErrorBoundary";

type ActiveRoute =
  | { kind: "home" }
  | { kind: "hub"; child: ChildProfile }
  | { kind: "studio"; child: ChildProfile; studio: StudioChoice }
  | { kind: "parent" }
  | { kind: "printable"; childId: string };

const chunkFallback = (
  <div className="flex min-h-screen items-center justify-center font-bold text-[#68594B]">
    正在打开工坊...
  </div>
);

function AppShell(): ReactElement {
  const {
    user,
    loading,
    rateLimitMessage,
    logoutPending,
    logoutError,
    clearRateLimitMessage,
    clearLogoutError,
    logout,
  } = useAuth();
  const [boot, setBoot] = useState<BootstrapDTO | null>(null);
  const [route, setRoute] = useState<ActiveRoute>({ kind: "home" });
  const [switchingMode, setSwitchingMode] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const bootSeqRef = useRef(0);

  // Silence in-progress TTS synchronously BEFORE route change so new view mount effects are never cut off
  const navigateTo = useCallback((nextRoute: ActiveRoute) => {
    stopSpeaking();
    setErrorMsg("");
    setRoute(nextRoute);
  }, []);

  // Single-RTT bootstrap with monotonic sequence guard so stale loads never overwrite newer profile saves
  const loadBootstrap = useCallback(async () => {
    const mySeq = bootSeqRef.current + 1;
    bootSeqRef.current = mySeq;
    try {
      const data = await apiClient.getBootstrap();
      if (bootSeqRef.current !== mySeq) return;
      setBoot(data);
      setErrorMsg("");
    } catch (err: unknown) {
      if (bootSeqRef.current !== mySeq) return;
      if (err instanceof AuthRequiredError) {
        // The auth layer already dropped the session; show the login gate.
        setBoot(null);
        return;
      }
      setErrorMsg("伴学服务暂未响应，请稍后刷新重试");
    }
  }, []);

  const handleChildCreated = useCallback(
    (child: ChildProfile) => {
      void loadBootstrap();
      navigateTo({ kind: "hub", child });
    },
    [loadBootstrap, navigateTo],
  );

  const activeUserId = user?.id ?? "";
  useEffect(() => {
    bootSeqRef.current += 1;
    setBoot(null);
    setRoute({ kind: "home" });
    setErrorMsg("");
    if (activeUserId) {
      void loadBootstrap();
    }
  }, [activeUserId, loadBootstrap]);

  useEffect(() => {
    try {
      window.localStorage.removeItem("family_boot_cache_v1");
    } catch {
      // Storage may be disabled in a private browsing session.
    }
  }, []);

  // Quietly warm up frequently used chunks during browser idle time after first paint
  useEffect(() => {
    if (!user || !boot || logoutPending || logoutError) return;
    const timer = window.setTimeout(() => {
      prefetchHubAndTopStudios(route.kind === "hub");
    }, 900);
    return () => window.clearTimeout(timer);
  }, [user, boot, logoutPending, logoutError, route.kind]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center font-bold text-[#68594B]">
        正在确认登录状态...
      </div>
    );
  }

  if (!user) {
    return <AuthGateView />;
  }

  if (logoutPending || logoutError) {
    return (
      <LogoutGuardCard
        userDisplayName={user.display_name}
        pending={logoutPending}
        errorMessage={logoutError}
        onRetryLogout={() => void logout()}
        onResumeSession={clearLogoutError}
      />
    );
  }

  if (!boot) {
    if (errorMsg) return <InlineRetryCard message={errorMsg} onRetry={() => void loadBootstrap()} />;
    return (
      <div className="flex min-h-screen items-center justify-center font-bold text-[#68594B]">
        正在加载家庭数据...
      </div>
    );
  }

  const handleToggleChildMode = async (child: ChildProfile, nextMode: AgeInteractionMode) => {
    setSwitchingMode(true);
    setErrorMsg("");
    const mySeq = bootSeqRef.current + 1;
    bootSeqRef.current = mySeq;
    try {
      const updated = await apiClient.updateChildProfile(child.id, { mode: nextMode });
      if (bootSeqRef.current !== mySeq) {
        await loadBootstrap();
        return;
      }
      setBoot((prev) => prev && ({
        ...prev,
        children: prev.children.map((c) => c.id === updated.id ? updated : c),
      }));
    } catch (err: unknown) {
      if (err instanceof AuthRequiredError || bootSeqRef.current !== mySeq) return;
      setErrorMsg("切换模式失败，请检查网络后重试");
    } finally {
      setSwitchingMode(false);
    }
  };

  const resolveLatestChild = (fallback: ChildProfile): ChildProfile =>
    boot?.children.find((c) => c.id === fallback.id) ?? fallback;

  const rateLimitBanner = rateLimitMessage ? (
    <div className="mx-auto mt-4 flex max-w-5xl items-center justify-between gap-3 rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] px-4 py-3 text-sm font-bold text-[#D96B43]">
      <span>{rateLimitMessage}</span>
      <button
        type="button"
        onClick={clearRateLimitMessage}
        className="shrink-0 rounded-lg border border-[#D96B43]/40 bg-white px-2.5 py-1 text-xs font-extrabold text-[#D96B43] hover:bg-[#FFEDE4]"
      >
        知道了
      </button>
    </div>
  ) : null;

  if (route.kind === "hub") {
    const activeChild = resolveLatestChild(route.child);
    return (
      <>
        {rateLimitBanner}
        <ChunkErrorBoundary>
          <Suspense fallback={chunkFallback}>
            <ChildSubjectHub
              child={activeChild}
              switchingMode={switchingMode}
              errorMsg={errorMsg}
              onToggleMode={(nextMode) => void handleToggleChildMode(activeChild, nextMode)}
              onSelectStudio={(studio) => navigateTo({ kind: "studio", child: activeChild, studio })}
              onBackHome={() => {
                void loadBootstrap();
                navigateTo({ kind: "home" });
              }}
            />
          </Suspense>
        </ChunkErrorBoundary>
      </>
    );
  }

  if (route.kind === "studio") {
    const child = resolveLatestChild(route.child);
    const { studio } = route;
    const backToHub = () => {
      void loadBootstrap();
      navigateTo({ kind: "hub", child });
    };

    const renderStudio = (): ReactElement => {
      if (studio === "math_lab") return <NumberSenseLabView child={child} onBack={backToHub} />;
      if (studio === "spatial_time") return <SpatialTimeLabView child={child} onBack={backToHub} />;
      if (studio === "toddler_play") {
        return <ToddlerPlaygroundView child={child} onBack={backToHub} />;
      }
      if (studio === "toddler_english") {
        return <ToddlerEnglishView child={child} onBack={backToHub} />;
      }
      if (studio === "phonics_lab") return <PhonicsLabView child={child} onBack={backToHub} />;
      if (studio === "forest_theater") {
        return <ForestTheaterView child={child} onBack={backToHub} />;
      }
      if (studio === "vocab_wall") {
        return (
          <VocabWallView
            child={child}
            onBack={backToHub}
            onStartEnglishQuiz={() => navigateTo({ kind: "studio", child, studio: "english" })}
          />
        );
      }
      if (studio === "storybook") return <StorybookStudioView key={child.id} child={child} onBack={backToHub} />;
      if (studio === "drawing_book") {
        return <MagicDrawingBookView child={child} onBack={backToHub} />;
      }
      if (child.mode === "director" && (studio === "math" || studio === "english")) {
        return <BrotherDirectorView child={child} track={studio} onExit={backToHub} />;
      }
      return (
        <SisterExplorerView
          child={child}
          track={studio}
          onExit={backToHub}
          onOpenDrawingBook={() => navigateTo({ kind: "studio", child, studio: "drawing_book" })}
        />
      );
    };

    return (
      <>
        {rateLimitBanner}
        <ChunkErrorBoundary>
          <Suspense fallback={chunkFallback}>{renderStudio()}</Suspense>
        </ChunkErrorBoundary>
      </>
    );
  }

  if (route.kind === "parent") {
    return (
      <>
        {rateLimitBanner}
        <ChunkErrorBoundary>
          <Suspense fallback={chunkFallback}>
            <ParentConsoleView
              onExit={() => {
                void loadBootstrap();
                navigateTo({ kind: "home" });
              }}
              onOpenPrintable={(cid) => navigateTo({ kind: "printable", childId: cid })}
            />
          </Suspense>
        </ChunkErrorBoundary>
      </>
    );
  }

  if (route.kind === "printable") {
    return (
      <ChunkErrorBoundary>
        <Suspense fallback={chunkFallback}>
          <PrintableWorksheetView
            childId={route.childId}
            onBack={() => navigateTo({ kind: "parent" })}
          />
        </Suspense>
      </ChunkErrorBoundary>
    );
  }

  return (
    <>
      {rateLimitBanner}
      <HomeLandingView
        boot={boot}
        errorMsg={errorMsg}
        onRetry={() => void loadBootstrap()}
        onOpenParent={() => navigateTo({ kind: "parent" })}
        onSelectChild={(child) => navigateTo({ kind: "hub", child })}
        user={user}
        logoutPending={logoutPending}
        onLogout={() => void logout()}
        onChildCreated={handleChildCreated}
      />
    </>
  );
}

export function App(): ReactElement {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}

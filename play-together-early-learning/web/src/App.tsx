import { type ReactElement, Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  ChildSubjectHub,
  ParentConsoleView,
  prefetchHubAndTopStudios,
  PrintableWorksheetView,
} from "./routes/lazyViews";
import { getStudioHeartbeatSource, renderStudioView } from "./routes/studioRegistry";
import { apiClient, AuthRequiredError } from "./services/apiClient";
import { AuthProvider, useAuth } from "./services/authContext";
import { useAppNavigation } from "./services/useAppNavigation";
import { LearningTimeGuard } from "./visualizers/LearningTimeGuard";
import type { AgeInteractionMode, BootstrapDTO, ChildProfile } from "./types/api";
import { AuthGateView } from "./views/AuthGateView";
import { HomeLandingView } from "./views/HomeLandingView";
import { InlineRetryCard } from "./visualizers/InlineRetryCard";
import { LogoutGuardCard } from "./visualizers/LogoutGuardCard";
import { ChunkErrorBoundary } from "./visualizers/ChunkErrorBoundary";
import { PageLoadingCard } from "./visualizers/PageLoadingCard";
import { ParentPinGateModal } from "./visualizers/ParentPinGateModal";

const chunkFallback = <PageLoadingCard label="正在打开工坊..." hint="马上铺开绘本与互动教具" />;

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
  const { route, navigateTo } = useAppNavigation(user?.id ?? "", boot?.children ?? []);
  const [switchingMode, setSwitchingMode] = useState(false);
  const [parentPinVerified, setParentPinVerified] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const bootSeqRef = useRef(0);
  const prevRouteKindRef = useRef(route.kind);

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
    setParentPinVerified(false);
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

  // Refresh bootstrap whenever returning from a studio or parent console (including browser Back)
  useEffect(() => {
    const prev = prevRouteKindRef.current;
    prevRouteKindRef.current = route.kind;
    if (route.kind !== "parent" && route.kind !== "printable") {
      setParentPinVerified(false);
    }
    if (!activeUserId) return;
    if ((prev === "studio" || prev === "parent") && (route.kind === "hub" || route.kind === "home")) {
      void loadBootstrap();
    }
  }, [route.kind, activeUserId, loadBootstrap]);

  // Quietly warm up frequently used chunks during browser idle time after first paint
  useEffect(() => {
    if (!user || !boot || logoutPending || logoutError) return;
    const timer = window.setTimeout(() => {
      prefetchHubAndTopStudios(route.kind === "hub");
    }, 900);
    return () => window.clearTimeout(timer);
  }, [user, boot, logoutPending, logoutError, route.kind]);

  if (loading) {
    return <PageLoadingCard label="正在确认登录状态..." hint="保护家庭学习档案安全" />;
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

  if (!boot || boot.user.id !== user.id) {
    if (errorMsg) return <InlineRetryCard message={errorMsg} onRetry={() => void loadBootstrap()} />;
    return <PageLoadingCard label="正在加载家庭数据..." hint="同步星星罐与上次学习进度" />;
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
              reviewQueue={boot.review_queues?.[activeChild.id] ?? null}
              starSummary={boot.star_summaries?.[activeChild.id] ?? null}
              resumeState={boot.resume_states?.[activeChild.id] ?? null}
              switchingMode={switchingMode}
              errorMsg={errorMsg}
              onToggleMode={(nextMode) => void handleToggleChildMode(activeChild, nextMode)}
              onSelectStudio={(studio) => navigateTo({ kind: "studio", child: activeChild, studio })}
              onResumeStudio={(studio, initialCursor) =>
                navigateTo({ kind: "studio", child: activeChild, studio, initialCursor })
              }
              onBackHome={() => navigateTo({ kind: "home" }, true)}
            />
          </Suspense>
        </ChunkErrorBoundary>
      </>
    );
  }

  if (route.kind === "studio") {
    const child = resolveLatestChild(route.child);
    const { studio } = route;
    const backToHub = () => navigateTo({ kind: "hub", child }, true);

    return (
      <>
        {rateLimitBanner}
        <ChunkErrorBoundary>
          <Suspense fallback={chunkFallback}>
            <LearningTimeGuard
              key={`${child.id}:${studio}`}
              childId={child.id}
              source={getStudioHeartbeatSource(studio)}
              onBack={backToHub}
            >
              {renderStudioView(studio, {
                child,
                initialCursor: route.initialCursor,
                starSummary: boot.star_summaries?.[child.id] ?? null,
                onBack: backToHub,
                onSelectStudio: (nextStudio, nextCursor) =>
                  navigateTo({
                    kind: "studio",
                    child,
                    studio: nextStudio,
                    initialCursor: nextCursor,
                  }),
              })}
            </LearningTimeGuard>
          </Suspense>
        </ChunkErrorBoundary>
      </>
    );
  }

  if (route.kind === "parent") {
    const needsPin = Boolean(boot.parent_pin_status?.console_lock_enabled) && !parentPinVerified;
    if (needsPin) {
      return (
        <>
          {rateLimitBanner}
          <ParentPinGateModal
            onVerified={() => setParentPinVerified(true)}
            onCancel={() => navigateTo({ kind: "home" }, true)}
          />
        </>
      );
    }
    return (
      <>
        {rateLimitBanner}
        <ChunkErrorBoundary>
          <Suspense fallback={chunkFallback}>
            <ParentConsoleView
              onExit={() => navigateTo({ kind: "home" }, true)}
              onOpenPrintable={(cid) => navigateTo({ kind: "printable", childId: cid })}
              onPinStatusChanged={(next) => {
                setParentPinVerified(true);
                setBoot((prev) => (prev ? { ...prev, parent_pin_status: next } : prev));
              }}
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
            onBack={() => navigateTo({ kind: "parent" }, true)}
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
        onResumeChildStudio={(child, studio, initialCursor) =>
          navigateTo({ kind: "studio", child, studio, initialCursor })
        }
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

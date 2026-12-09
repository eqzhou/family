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
import { apiClient, AuthRequiredError, setAuthRequiredHandler } from "./services/apiClient";
import { stopSpeaking } from "./speech/speechBridge";
import type { AgeInteractionMode, BootstrapDTO, ChildProfile } from "./types/api";
import { FamilyPasscodeGate } from "./views/FamilyPasscodeGate";
import { HomeLandingView } from "./views/HomeLandingView";
import { InlineRetryCard } from "./visualizers/InlineRetryCard";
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

export function App(): ReactElement {
  const [boot, setBoot] = useState<BootstrapDTO | null>(null);
  const [authState, setAuthState] = useState<"checking" | "locked" | "ready">("checking");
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
      setAuthState("ready");
      setErrorMsg("");
    } catch (err: unknown) {
      if (bootSeqRef.current !== mySeq) return;
      if (err instanceof AuthRequiredError) {
        setBoot(null);
        setAuthState("locked");
        return;
      }
      setErrorMsg("伴学服务暂未响应，请稍后刷新重试");
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.removeItem("family_boot_cache_v1");
    } catch {
      // Storage may be disabled in a private browsing session.
    }
    setAuthRequiredHandler(() => {
      stopSpeaking();
      bootSeqRef.current += 1;
      setRoute({ kind: "home" });
      setBoot(null);
      setAuthState("locked");
    });
    void loadBootstrap();
    return () => {
      setAuthRequiredHandler(null);
    };
  }, [loadBootstrap]);

  // Quietly warm up frequently used chunks during browser idle time after first paint
  useEffect(() => {
    if (authState !== "ready") return;
    const timer = window.setTimeout(() => {
      prefetchHubAndTopStudios(route.kind === "hub");
    }, 900);
    return () => window.clearTimeout(timer);
  }, [authState, route.kind]);

  if (authState === "checking") {
    if (errorMsg) return <InlineRetryCard message={errorMsg} onRetry={() => void loadBootstrap()} />;
    return (
      <div className="flex min-h-screen items-center justify-center font-bold text-[#68594B]">
        正在打开家庭启蒙工坊...
      </div>
    );
  }

  if (authState === "locked") {
    return <FamilyPasscodeGate onAuthenticated={() => {
      setAuthState("checking");
      setErrorMsg("");
      return loadBootstrap();
    }} />;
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

  if (route.kind === "hub") {
    const activeChild = resolveLatestChild(route.child);
    return (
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
      <ChunkErrorBoundary>
        <Suspense fallback={chunkFallback}>{renderStudio()}</Suspense>
      </ChunkErrorBoundary>
    );
  }

  if (route.kind === "parent") {
    return (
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
    <HomeLandingView
      boot={boot}
      errorMsg={errorMsg}
      onRetry={() => void loadBootstrap()}
      onOpenParent={() => navigateTo({ kind: "parent" })}
      onSelectChild={(child) => navigateTo({ kind: "hub", child })}
    />
  );
}

import { type ReactElement, Suspense, useEffect, useState } from "react";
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
import { stopSpeaking } from "./speech/speechBridge";
import type { AgeInteractionMode, BootstrapDTO, ChildProfile } from "./types/api";
import { FamilyPasscodeGate } from "./views/FamilyPasscodeGate";
import { HomeLandingView } from "./views/HomeLandingView";

const BOOT_CACHE_KEY = "family_boot_cache_v1";

function readCachedBootstrap(): BootstrapDTO | null {
  try {
    const raw = window.localStorage.getItem(BOOT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BootstrapDTO;
    return Array.isArray(parsed.children) ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedBootstrap(data: BootstrapDTO | null): void {
  try {
    if (data === null) {
      window.localStorage.removeItem(BOOT_CACHE_KEY);
    } else {
      window.localStorage.setItem(BOOT_CACHE_KEY, JSON.stringify(data));
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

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
  const initialBoot = readCachedBootstrap();
  const [authState, setAuthState] = useState<"checking" | "locked" | "ready">(
    initialBoot ? "ready" : "checking",
  );
  const [boot, setBoot] = useState<BootstrapDTO | null>(initialBoot);
  const [route, setRoute] = useState<ActiveRoute>({ kind: "home" });
  const [switchingMode, setSwitchingMode] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Single-RTT bootstrap: 200 renders immediately, 401 opens passcode gate
  const loadBootstrap = () => {
    apiClient
      .getBootstrap()
      .then((data) => {
        writeCachedBootstrap(data);
        setBoot(data);
        setAuthState("ready");
        setErrorMsg("");
      })
      .catch((err: unknown) => {
        if (err instanceof AuthRequiredError) {
          writeCachedBootstrap(null);
          setBoot(null);
          setAuthState("locked");
          return;
        }
        setAuthState("ready");
        setErrorMsg("伴学服务暂未响应，请稍后刷新重试");
      });
  };

  useEffect(() => {
    loadBootstrap();
  }, []);

  // Quietly warm up frequently used chunks during browser idle time after first paint
  useEffect(() => {
    if (authState !== "ready") return;
    const timer = window.setTimeout(() => {
      prefetchHubAndTopStudios(route.kind === "hub");
    }, 900);
    return () => window.clearTimeout(timer);
  }, [authState, route.kind]);

  // Immediately silence any in-progress TTS whenever navigating between screens
  useEffect(() => {
    stopSpeaking();
  }, [route]);

  if (authState === "checking") {
    return (
      <div className="flex min-h-screen items-center justify-center font-bold text-[#68594B]">
        正在打开家庭启蒙工坊...
      </div>
    );
  }

  if (authState === "locked") {
    return <FamilyPasscodeGate onAuthenticated={loadBootstrap} />;
  }

  const handleToggleChildMode = async (child: ChildProfile, nextMode: AgeInteractionMode) => {
    setSwitchingMode(true);
    try {
      const updated = await apiClient.updateChildProfile(child.id, { mode: nextMode });
      setBoot((prev) => {
        if (!prev) return prev;
        const nextBoot = {
          ...prev,
          children: prev.children.map((c) => (c.id === updated.id ? updated : c)),
        };
        writeCachedBootstrap(nextBoot);
        return nextBoot;
      });
      setRoute((prev) => (prev.kind === "hub" ? { kind: "hub", child: updated } : prev));
    } catch {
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
      <Suspense fallback={chunkFallback}>
        <ChildSubjectHub
          child={activeChild}
          switchingMode={switchingMode}
          onToggleMode={(nextMode) => void handleToggleChildMode(activeChild, nextMode)}
          onSelectStudio={(studio) => setRoute({ kind: "studio", child: activeChild, studio })}
          onBackHome={() => {
            loadBootstrap();
            setRoute({ kind: "home" });
          }}
        />
      </Suspense>
    );
  }

  if (route.kind === "studio") {
    const child = resolveLatestChild(route.child);
    const { studio } = route;
    const backToHub = () => {
      loadBootstrap();
      setRoute({ kind: "hub", child });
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
            onStartEnglishQuiz={() => setRoute({ kind: "studio", child, studio: "english" })}
          />
        );
      }
      if (studio === "storybook") return <StorybookStudioView child={child} onBack={backToHub} />;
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
          onOpenDrawingBook={() => setRoute({ kind: "studio", child, studio: "drawing_book" })}
        />
      );
    };

    return <Suspense fallback={chunkFallback}>{renderStudio()}</Suspense>;
  }

  if (route.kind === "parent") {
    return (
      <Suspense fallback={chunkFallback}>
        <ParentConsoleView
          onExit={() => {
            loadBootstrap();
            setRoute({ kind: "home" });
          }}
          onOpenPrintable={(cid) => setRoute({ kind: "printable", childId: cid })}
        />
      </Suspense>
    );
  }

  if (route.kind === "printable") {
    return (
      <Suspense fallback={chunkFallback}>
        <PrintableWorksheetView
          childId={route.childId}
          onBack={() => setRoute({ kind: "parent" })}
        />
      </Suspense>
    );
  }

  return (
    <HomeLandingView
      boot={boot}
      errorMsg={errorMsg}
      onOpenParent={() => setRoute({ kind: "parent" })}
      onSelectChild={(child) => setRoute({ kind: "hub", child })}
    />
  );
}

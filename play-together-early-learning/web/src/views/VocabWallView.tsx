import { ArrowLeft, BookOpen, Headphones, Play, Square, Star } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import { useChildStars } from "../services/useChildStars";
import { useVocabWallResume } from "../services/useVocabWallResume";
import { speakText, stopSpeaking } from "../speech/speechBridge";
import { playMarimbaStep, playTapPop } from "../speech/soundEffects";
import type { ChildProfile, ChildStarSummary, ResumeCursor, VocabWallItem } from "../types/api";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { VocabBrowseGrid, VocabFilterBar } from "../visualizers/VocabBrowseGrid";
import { VocabListenQuizPanel } from "../visualizers/VocabListenQuizPanel";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
  onStartEnglishQuiz: () => void;
}

type WallMode = "browse" | "quiz";

export function VocabWallView({
  child,
  initialCursor,
  starSummary,
  onBack,
  onStartEnglishQuiz,
}: Props): ReactElement {
  const starState = useChildStars(child.id, starSummary);
  const [words, setWords] = useState<VocabWallItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [listenNotice, setListenNotice] = useState("");
  const [wallMode, setWallMode] = useState<WallMode>("browse");
  const [onlyUnmastered, setOnlyUnmastered] = useState(false);
  const [autoPlaying, setAutoPlaying] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const [reloadSeq, setReloadSeq] = useState(0);
  const autoSeqRef = useRef(0);
  const lastTapRef = useRef<{ id: string; at: number }>({ id: "", at: 0 });
  const mountedRef = useRef(true);

  const stopContinuousListen = () => {
    autoSeqRef.current += 1;
    setListenNotice("");
    setAutoPlaying(false);
    setSpeakingId(null);
    stopSpeaking();
  };

  const { activeCat, activeStage, setActiveCat, setActiveStage } = useVocabWallResume(
    child.id,
    initialCursor,
    stopContinuousListen,
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      autoSeqRef.current += 1;
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadError("");
    setLoaded(false);
    apiClient
      .getVocabWall(child.id)
      .then((res) => {
        if (cancelled) return;
        setWords(res.words);
        setLoaded(true);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "词典加载失败，请重试");
        }
      });
    return () => {
      cancelled = true;
      stopSpeaking();
    };
  }, [child.id, reloadSeq]);

  const filtered = words.filter((w) => {
    if (activeCat !== "all" && w.category !== activeCat) return false;
    if (activeStage !== "ALL" && w.stage !== activeStage) return false;
    if (onlyUnmastered && w.mastery_level >= 1) return false;
    return true;
  });

  const syncWordPractice = (wordId: string) => {
    void apiClient
      .practiceVocabWord(child.id, wordId)
      .then((res) => {
        if (!mountedRef.current) return;
        setWords((prev) =>
          prev.map((w) =>
            w.id === wordId
              ? {
                  ...w,
                  mastery_level: Math.max(w.mastery_level, res.mastery.level),
                  practiced_count: Math.max(res.practiced_count, w.practiced_count),
                }
              : w,
          ),
        );
      })
      .catch(() => {
        if (mountedRef.current) setListenNotice("练习记录暂时没同步，可以继续听。");
      });
  };

  const handleTapWord = async (item: VocabWallItem) => {
    const now = Date.now();
    if (lastTapRef.current.id === item.id && now - lastTapRef.current.at < 350) return;
    lastTapRef.current = { id: item.id, at: now };
    stopContinuousListen();
    const mySeq = autoSeqRef.current;
    playMarimbaStep(item.practiced_count % 6);
    setSpeakingId(item.id);
    const completed = await speakText(item.word, "en-US");
    if (mountedRef.current && autoSeqRef.current === mySeq) {
      if (completed) syncWordPractice(item.id);
      else setListenNotice("声音没播完，点图卡再听一次吧。");
      setSpeakingId((cur) => (cur === item.id ? null : cur));
    }
  };

  const handleToggleAutoListen = async () => {
    playTapPop();
    if (autoPlaying) {
      stopContinuousListen();
      return;
    }
    if (filtered.length === 0) return;
    stopContinuousListen();
    const token = autoSeqRef.current;
    setAutoPlaying(true);
    for (const item of filtered) {
      if (!mountedRef.current || autoSeqRef.current !== token) break;
      setSpeakingId(item.id);
      const ok = await speakText(item.word, "en-US");
      if (!mountedRef.current || autoSeqRef.current !== token) break;
      if (!ok) {
        setListenNotice("连播已暂停，点图卡可以再听一次。");
        break;
      }
      syncWordPractice(item.id);
    }
    if (mountedRef.current && autoSeqRef.current === token) {
      setAutoPlaying(false);
      setSpeakingId(null);
    }
  };

  const handleQuizSolved = (item: VocabWallItem, firstTry: boolean) => {
    syncWordPractice(item.id);
    apiClient.recordEnglishLabPracticeSafe(child.id, {
      skillId: item.id,
      correct: true,
      attemptNumber: firstTry ? 1 : 2,
      detailNote: "vocab_wall_quiz",
    });
    if (firstTry) {
      starState.recordClientStar("vocab_wall", `单词墙听音找卡·${item.word}`);
      setWords((prev) =>
        prev.map((w) =>
          w.id === item.id ? { ...w, mastery_level: Math.max(1, w.mastery_level) } : w,
        ),
      );
    }
  };

  const practicedTotal = words.filter((w) => w.practiced_count > 0).length;

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-5 px-4 pb-10 pt-3 sm:px-8 sm:pt-5">
      <CelebrationBurst burstKey={starState.burstKey} />

      <header className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#2B241E]/12 bg-[#FAF5EB]/92 px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(74,52,30,0.14)] backdrop-blur-md">
        <button
          type="button"
          onClick={() => {
            stopContinuousListen();
            onBack();
          }}
          className="tactile-btn inline-flex items-center gap-1.5 rounded-xl border-[#2B241E]/22 bg-[#FFFDF8] px-3.5 py-1.5 text-sm font-extrabold text-[#2B241E] hover:bg-[#F3EAD8]"
        >
          <ArrowLeft className="h-4 w-4" /> 工坊
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-2xl border-2 border-[#2B241E] bg-[#FAF6EE] p-1 text-xs font-extrabold">
            <button
              type="button"
              aria-pressed={wallMode === "browse"}
              onClick={() => {
                playTapPop();
                setWallMode("browse");
              }}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 transition ${
                wallMode === "browse" ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" /> 图卡点读
            </button>
            <button
              type="button"
              aria-pressed={wallMode === "quiz"}
              onClick={() => {
                playTapPop();
                stopContinuousListen();
                setWallMode("quiz");
              }}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 transition ${
                wallMode === "quiz" ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
              }`}
            >
              <Headphones className="h-3.5 w-3.5" /> 听音找卡
            </button>
          </div>

          <div
            key={`star-${starState.burstKey}`}
            className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#D89216]/45 bg-[#FEF6E0] px-3.5 py-1.5 text-xs font-extrabold text-[#7D520A] sm:text-sm ${
              starState.burstKey > 0 ? "animate-star-bump" : ""
            }`}
          >
            <Star className="h-4 w-4 fill-[#D89216] text-[#D89216]" />
            星罐 {starState.availableStars}
            {starState.sessionStars > 0 ? `（本次 +${starState.sessionStars}）` : ""}
          </div>
        </div>
      </header>

      {starState.cappedNote && (
        <p role="status" className="rounded-2xl bg-[#FEF6E0] px-4 py-2 text-center text-xs font-extrabold text-[#7D520A]">
          {starState.cappedNote}
        </p>
      )}

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] px-5 py-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#2B241E] sm:text-2xl">
            {child.display_name}的有声图画词典
          </h1>
          <p className="mt-0.5 text-xs font-semibold text-[#68594B] sm:text-sm">
            {loaded ? `当前显示 ${filtered.length} / ${words.length} 词 · 已练习 ${practicedTotal} 词` : "听一听，找一找"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {wallMode === "browse" && filtered.length > 0 && (
            <button
              type="button"
              aria-pressed={autoPlaying}
              onClick={() => void handleToggleAutoListen()}
              className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] px-4 py-2 text-xs font-extrabold transition sm:text-sm ${
                autoPlaying ? "bg-[#D96B43] text-white" : "bg-[#F6D58E] text-[#2B241E]"
              }`}
            >
              {autoPlaying ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {autoPlaying ? "停止连播" : "连播本组磨耳朵"}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              stopContinuousListen();
              onStartEnglishQuiz();
            }}
            className="rounded-full border-2 border-[#2B241E] bg-[#388660] px-4 py-2 text-xs font-extrabold text-white shadow-2xs sm:text-sm"
          >
            去英语闯关 →
          </button>
        </div>
      </section>

      <VocabFilterBar
        activeCat={activeCat}
        activeStage={activeStage}
        onlyUnmastered={onlyUnmastered}
        onSelectCat={setActiveCat}
        onSelectStage={setActiveStage}
        onToggleUnmastered={(checked) => {
          stopContinuousListen();
          setOnlyUnmastered(checked);
        }}
      />

      {listenNotice && <p role="status" className="text-center text-sm font-bold text-[#68594B]">{listenNotice}</p>}
      {loadError ? (
        <InlineRetryCard
          message={loadError}
          onRetry={() => setReloadSeq((n) => n + 1)}
          retryLabel="重新加载图画词典"
        />
      ) : !loaded ? (
        <p role="status" className="text-center font-bold">正在准备图卡…</p>
      ) : wallMode === "quiz" ? (
        <VocabListenQuizPanel
          key={`${activeCat}:${activeStage}:${onlyUnmastered}`}
          pool={filtered}
          onSolvedWord={handleQuizSolved}
          onResetFilters={() => {
            setWallMode("browse");
            setActiveCat("all");
            setActiveStage("ALL");
            setOnlyUnmastered(false);
          }}
        />
      ) : (
        <VocabBrowseGrid
          items={filtered}
          speakingId={speakingId}
          onTapWord={(item) => void handleTapWord(item)}
        />
      )}
    </div>
  );
}

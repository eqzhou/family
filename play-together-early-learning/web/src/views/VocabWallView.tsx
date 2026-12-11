import { ArrowLeft, Star, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import { readCursorString } from "../services/resumeUi";
import { speakText, stopSpeaking } from "../speech/speechBridge";
import { playMarimbaStep, playTapPop } from "../speech/soundEffects";
import type { ChildProfile, ResumeCursor, VocabWallItem } from "../types/api";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { TokenIllustration } from "../visualizers/SvgIcons";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  onBack: () => void;
  onStartEnglishQuiz: () => void;
}

const CATEGORIES: Array<{ id: string; label: string; icon: string }> = [
  { id: "all", label: "全部", icon: "star" },
  { id: "color", label: "颜色", icon: "color_red" },
  { id: "number", label: "数字", icon: "num_3" },
  { id: "animal", label: "动物", icon: "duck" },
  { id: "food", label: "食物", icon: "apple" },
  { id: "object", label: "事物", icon: "bus" },
  { id: "body_family", label: "身体", icon: "nose" },
  { id: "action", label: "动作", icon: "jump" },
];

const STAGES = ["ALL", "E0", "E1", "E2", "E3"] as const;
type StageFilter = (typeof STAGES)[number];

export function VocabWallView({
  child,
  initialCursor,
  onBack,
  onStartEnglishQuiz,
}: Props): ReactElement {
  const hasInitialFilter = Boolean(
    readCursorString(initialCursor, "category") || readCursorString(initialCursor, "sub_mode"),
  );
  const [words, setWords] = useState<VocabWallItem[]>([]);
  const [activeCat, setActiveCatState] = useState<string>(() => {
    const raw = readCursorString(initialCursor, "category");
    return CATEGORIES.some((c) => c.id === raw) ? raw : "all";
  });
  const [activeStage, setActiveStageState] = useState<StageFilter>(() => {
    const raw = readCursorString(initialCursor, "sub_mode");
    return STAGES.includes(raw as StageFilter) ? (raw as StageFilter) : "ALL";
  });
  const [resumeHydrated, setResumeHydrated] = useState(hasInitialFilter);
  const userFilteredRef = useRef(hasInitialFilter);
  const [onlyUnmastered, setOnlyUnmastered] = useState(false);

  const setActiveCat = (cat: string) => {
    userFilteredRef.current = true;
    setResumeHydrated(true);
    setActiveCatState(cat);
  };
  const setActiveStage = (stage: StageFilter) => {
    userFilteredRef.current = true;
    setResumeHydrated(true);
    setActiveStageState(stage);
  };

  useEffect(() => {
    if (hasInitialFilter) return;
    let cancelled = false;
    void apiClient
      .getChildResume(child.id)
      .then((bundle) => {
        if (cancelled || userFilteredRef.current) return;
        const saved = bundle.by_studio.vocab_wall?.cursor;
        const cat = readCursorString(saved, "category");
        const stage = readCursorString(saved, "sub_mode");
        if (CATEGORIES.some((c) => c.id === cat)) setActiveCatState(cat);
        if (STAGES.includes(stage as StageFilter)) setActiveStageState(stage as StageFilter);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setResumeHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, [child.id, hasInitialFilter]);

  useEffect(() => {
    if (!resumeHydrated) return;
    const catLabel = CATEGORIES.find((c) => c.id === activeCat)?.label ?? "全部";
    apiClient.upsertChildResumeSafe(child.id, "vocab_wall", {
      titleZh: "有声单词墙",
      subtitleZh: `分类：${catLabel}${activeStage !== "ALL" ? ` · ${activeStage}` : ""}`,
      cursor: { category: activeCat, sub_mode: activeStage },
    });
  }, [child.id, activeCat, activeStage, resumeHydrated]);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const [reloadSeq, setReloadSeq] = useState(0);
  const tapSeqRef = useRef(0);
  const lastTapRef = useRef<{ id: string; at: number }>({ id: "", at: 0 });
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadError("");
    apiClient
      .getVocabWall(child.id)
      .then((res) => {
        if (!cancelled) setWords(res.words);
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

  const handleTapWord = async (item: VocabWallItem) => {
    const now = Date.now();
    if (lastTapRef.current.id === item.id && now - lastTapRef.current.at < 350) {
      return;
    }
    lastTapRef.current = { id: item.id, at: now };
    const mySeq = tapSeqRef.current + 1;
    tapSeqRef.current = mySeq;

    playMarimbaStep(item.practiced_count % 6);
    setSpeakingId(item.id);
    void apiClient
      .practiceVocabWord(child.id, item.id)
      .then((res) => {
        if (!mountedRef.current) return;
        setWords((prev) =>
          prev.map((w) =>
            w.id === item.id
              ? {
                  ...w,
                  mastery_level: res.mastery.level,
                  practiced_count: Math.max(res.practiced_count, w.practiced_count),
                }
              : w,
          ),
        );
      })
      .catch(() => undefined);
    await speakText(item.word, "en-US");
    if (mountedRef.current && tapSeqRef.current === mySeq) {
      setSpeakingId((cur) => (cur === item.id ? null : cur));
    }
  };

  const practicedTotal = words.filter((w) => w.practiced_count > 0).length;

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 px-4 py-6 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] px-4 py-2 text-sm font-bold text-[#2B241E] hover:bg-[#F3EAD8]"
        >
          <ArrowLeft className="h-4 w-4" /> 返回分科工坊
        </button>

        <button
          type="button"
          onClick={onStartEnglishQuiz}
          className="rounded-full border-2 border-[#2B241E] bg-[#388660] px-5 py-2 text-sm font-extrabold text-white shadow-sm transition hover:scale-105"
        >
          去玩听音辨图闯关 →
        </button>
      </header>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] px-6 py-5">
        <div>
          <h1 className="text-2xl font-extrabold text-[#2B241E]">
            {child.display_name}的有声图画词典（先点读认识，再闯关）
          </h1>
          <p className="mt-1 text-sm text-[#68594B]">
            点图卡听发音，去听音辨图闯关积累熟练星标。
          </p>
        </div>
        <div className="rounded-2xl bg-[#FEF6E0] px-4 py-2 text-sm font-extrabold text-[#2B241E]">
          当前显示 {filtered.length} / {words.length || 72} 词 · 已练习 {practicedTotal} 词
        </div>
      </section>

      <nav className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              playTapPop();
              setActiveCat(cat.id);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] px-3.5 py-1.5 text-sm font-extrabold transition active:scale-95 ${
              activeCat === cat.id ? "bg-[#F6D58E] text-[#2B241E]" : "bg-[#FFFDF8] text-[#68594B]"
            }`}
          >
            <TokenIllustration iconKey={cat.icon} size={22} />
            {cat.label}
          </button>
        ))}
      </nav>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-[#68594B]">阶段：</span>
        {STAGES.map((stage) => (
          <button
            key={stage}
            type="button"
            onClick={() => {
              playTapPop();
              setActiveStage(stage);
            }}
            className={`rounded-full border border-[#2B241E] px-3 py-1 text-xs font-extrabold ${
              activeStage === stage ? "bg-[#D8E9FA] text-[#1D4E7A]" : "bg-[#FFFDF8] text-[#68594B]"
            }`}
          >
            {stage}
          </button>
        ))}
        <label className="ml-1 inline-flex items-center gap-1.5 rounded-full border border-[#2B241E]/25 bg-[#FFFDF8] px-3 py-1 text-xs font-bold text-[#2B241E]">
          <input
            type="checkbox"
            checked={onlyUnmastered}
            onChange={(e) => setOnlyUnmastered(e.target.checked)}
            className="h-3.5 w-3.5"
          />
          仅看未熟练
        </label>
      </div>

      {loadError ? (
        <InlineRetryCard
          message={loadError}
          onRetry={() => setReloadSeq((n) => n + 1)}
          retryLabel="重新加载图画词典"
        />
      ) : (
        <main className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4">
          {filtered.length === 0 && (
            <div className="col-span-full rounded-3xl border-2 border-dashed border-[#2B241E]/25 bg-[#FFFDF8] p-8 text-center">
              <p className="text-base font-extrabold text-[#2B241E]">
                这个筛选组合下暂时没有单词卡
              </p>
              <p className="mt-1 text-sm font-semibold text-[#68594B]">
                试试切换阶段、分类，或关闭「仅看未熟练」看看全部词库。
              </p>
            </div>
          )}
          {filtered.map((item) => {
            const isSpeaking = speakingId === item.id;
            const stars = item.mastery_level;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => void handleTapWord(item)}
                className={`flex flex-col items-center justify-between gap-2.5 rounded-3xl border-2 p-4 text-center transition hover:-translate-y-1 ${
                  isSpeaking
                    ? "border-[#388660] bg-[#EBF7F0] scale-103"
                    : "border-[#2B241E] bg-[#FFFDF8] hover:bg-[#FFF9EB]"
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="rounded-md bg-[#FAF6EE] px-2 py-0.5 text-[11px] font-bold text-[#68594B]">
                    {item.stage}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3].map((idx) => (
                      <Star
                        key={idx}
                        className={`h-3.5 w-3.5 ${
                          idx <= stars
                            ? "fill-[#D89216] text-[#D89216]"
                            : "text-[#2B241E]/20"
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <TokenIllustration iconKey={item.icon_key} size={84} tintHex={item.color_hex} />

                <div>
                  <div className="inline-flex items-center gap-1.5 text-xl font-extrabold text-[#2B241E]">
                    <span>{item.word}</span>
                    <Volume2
                      className={`h-4 w-4 ${isSpeaking ? "animate-pulse text-[#388660]" : "text-[#68594B]"}`}
                    />
                  </div>
                  <p className="text-xs font-semibold text-[#68594B]">{item.phonics_sound}</p>
                </div>
              </button>
            );
          })}
        </main>
      )}
    </div>
  );
}

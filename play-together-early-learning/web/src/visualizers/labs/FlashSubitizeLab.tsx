import { Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playFanfare, playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import type { MathProblem } from "../../types/api";
import { FlashCardStage } from "./FlashCardStage";
import { FlashRoundSummaryCard } from "./FlashRoundSummaryCard";
import {
  FLASH_ROUND_DONE_VOICE_ZH,
  FLASH_ROUND_SIZE,
  type FlashRoundItem,
  isFirstLook,
  isFlashRoundComplete,
  recordFlashSolved,
  summarizeFlashRound,
} from "./flashRoundProgress";
import { LabRoundBanner } from "./labRoundBanner";

type FlashLevel = 1 | 2 | 3;
type FlashSpeedKey = "slow" | "medium" | "lightning";

const SPEED_OPTIONS: ReadonlyArray<{ key: FlashSpeedKey; label: string; ms: number }> = [
  { key: "slow", label: "慢 2.2s", ms: 2200 },
  { key: "medium", label: "中 1.4s", ms: 1400 },
  { key: "lightning", label: "闪电 0.85s", ms: 850 },
];

const LEVEL_META: Record<FlashLevel, { label: string; firstKey: number; count: number }> = {
  1: { label: "1–6 启蒙", firstKey: 1, count: 6 },
  2: { label: "5–10 群组", firstKey: 5, count: 6 },
  3: { label: "11–20 满十", firstKey: 11, count: 10 },
};

interface Props {
  childId: string;
  onStarEarned: () => void;
  onBonusStar?: (reasonZh: string, sourceKey: string) => void;
  onRestBack?: () => void;
}

export function FlashSubitizeLab({
  childId,
  onStarEarned,
  onBonusStar,
  onRestBack,
}: Props): ReactElement {
  const [difficulty, setDifficulty] = useState<FlashLevel | null>(null);
  const [speedKey, setSpeedKey] = useState<FlashSpeedKey>("slow");
  const [problem, setProblem] = useState<MathProblem | null>(null);
  const [visible, setVisible] = useState(true);
  const [solved, setSolved] = useState(false);
  const [replayed, setReplayed] = useState(false);
  const [wrongCount, setWrongCount] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [loadError, setLoadError] = useState("");
  const [wrongAns, setWrongAns] = useState<string | null>(null);
  const [flashNonce, setFlashNonce] = useState(0);
  const [roundItems, setRoundItems] = useState<FlashRoundItem[]>([]);
  const [completedRounds, setCompletedRounds] = useState(0);
  const [showSummary, setShowSummary] = useState(false);
  const reqSeqRef = useRef(0);
  const lastShownRef = useRef<{ answer: string; iconKey: string } | null>(null);
  const activeDiff: FlashLevel = difficulty ?? 1;
  const flashMs = SPEED_OPTIONS.find((s) => s.key === speedKey)?.ms ?? 2200;

  const loadNext = useCallback(
    (diff?: FlashLevel) => {
      const seq = reqSeqRef.current + 1;
      reqSeqRef.current = seq;
      stopSpeaking();
      setProblem(null);
      setLoadError("");
      setSolved(false);
      setWrongCount(0);
      setReplayed(false);
      setWrongAns(null);
      setFeedback("");
      setVisible(true);
      const last = lastShownRef.current;
      apiClient
        .getMathLabChallenge(childId, "flash", diff, {
          excludeAnswer: last?.answer,
          excludeIcon: last?.iconKey,
        })
        .then((prob) => {
          if (reqSeqRef.current !== seq) return;
          if (diff === undefined && prob.recommended_difficulty) {
            const rec = Math.max(1, Math.min(3, prob.recommended_difficulty)) as FlashLevel;
            setDifficulty(rec);
          }
          lastShownRef.current = {
            answer: prob.expected_answer,
            iconKey: prob.visual_spec.icon_key,
          };
          setProblem(prob);
          setFlashNonce((n) => n + 1);
          void speakText("小眼睛看清楚，准备闪现啦！", "zh-CN");
        })
        .catch((err: unknown) => {
          if (reqSeqRef.current === seq) {
            setLoadError(err instanceof Error ? err.message : "快闪卡牌加载失败，请重试");
          }
        });
    },
    [childId],
  );

  useEffect(() => {
    setRoundItems([]);
    setShowSummary(false);
    loadNext(difficulty ?? undefined);
    return () => {
      reqSeqRef.current += 1;
      stopSpeaking();
    };
  }, [difficulty, loadNext]);

  const keepOpenForScaffold = wrongCount >= 2;

  useEffect(() => {
    if (!problem || solved || !visible || keepOpenForScaffold || showSummary) return;
    const timer = window.setTimeout(() => setVisible(false), flashMs);
    return () => window.clearTimeout(timer);
  }, [problem, solved, visible, flashNonce, flashMs, keepOpenForScaffold, showSummary]);

  const handlePickNumber = (num: number) => {
    if (!problem || solved) return;
    const ans = String(num);
    const expected = problem.expected_answer;
    if (ans === expected) {
      playSuccessChime();
      setSolved(true);
      setVisible(true);
      setWrongAns(null);
      const spec = problem.visual_spec;
      const gA = spec.flash_group_a ?? 0;
      const gB = spec.flash_group_b ?? 0;
      const firstTry = isFirstLook(wrongCount, replayed);
      const explain =
        spec.flash_layout === "dice" && spec.primary_count <= 6
          ? `骰子点阵上正好有 ${expected} 个！`
          : `${gA} 个和 ${gB} 个合起来，正好是 ${expected} 个！`;
      setFeedback(explain);
      setRoundItems((prev) =>
        recordFlashSolved(prev, {
          problemId: problem.problem_id,
          answer: expected,
          iconKey: spec.icon_key,
          firstTry,
        }),
      );
      onStarEarned();
      void speakText(explain, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "flash_subitize",
        correct: true,
        attemptNumber: wrongCount + 1,
        detailNote: `${spec.flash_layout}=${expected}`,
      });
    } else {
      playGentleNudge();
      const nextWrong = wrongCount + 1;
      setWrongCount(nextWrong);
      setWrongAns(ans);
      setVisible(true);
      setFlashNonce((n) => n + 1);
      const nudge =
        nextWrong >= 2
          ? "这次让图案一直亮着，我们慢慢点一点，数清楚。"
          : "差点就对啦！再闪一次给你看，试着看成两小堆或满十盒！";
      setFeedback(nudge);
      void speakText(nudge, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "flash_subitize",
        correct: false,
        attemptNumber: nextWrong,
      });
    }
  };

  const roundDone = isFlashRoundComplete(roundItems);
  const firstTryCount = roundItems.filter((item) => item.firstTry).length;
  const meta = LEVEL_META[activeDiff];

  if (showSummary) {
    const canSpeedUp = firstTryCount >= 4 && speedKey !== "lightning";
    const canLevelUp = firstTryCount >= 4 && activeDiff < 3 && speedKey === "lightning";
    const nextSpeed: FlashSpeedKey = speedKey === "slow" ? "medium" : "lightning";
    return (
      <FlashRoundSummaryCard
        summary={summarizeFlashRound(roundItems, completedRounds + 1)}
        difficultyLabel={meta.label}
        onRestBack={onRestBack}
        upgradeLabel={
          canSpeedUp
            ? `表现超神（${firstTryCount}/5 一次看准）！加速到 ${SPEED_OPTIONS.find((s) => s.key === nextSpeed)?.label}`
            : canLevelUp
              ? `解锁下一档：${LEVEL_META[(activeDiff + 1) as FlashLevel].label}`
              : undefined
        }
        onUpgrade={
          canSpeedUp
            ? () => {
                setCompletedRounds((c) => c + 1);
                setSpeedKey(nextSpeed);
                setRoundItems([]);
                setShowSummary(false);
                loadNext(activeDiff);
              }
            : canLevelUp
              ? () => {
                  setCompletedRounds((c) => c + 1);
                  setDifficulty((activeDiff + 1) as FlashLevel);
                  setRoundItems([]);
                  setShowSummary(false);
                }
              : undefined
        }
        onNextRound={() => {
          setCompletedRounds((c) => c + 1);
          setRoundItems([]);
          setShowSummary(false);
          loadNext(activeDiff);
        }}
      />
    );
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {([1, 2, 3] as const).map((level) => (
          <button
            key={level}
            aria-pressed={activeDiff === level}
            type="button"
            onClick={() => {
              playTapPop();
              setDifficulty(level);
            }}
            className={`min-h-10 rounded-full border-2 border-[#2B241E] px-3.5 py-1 text-xs font-extrabold sm:text-sm ${
              activeDiff === level ? "bg-[#F6D58E]" : "bg-[#FFFDF8]"
            }`}
          >
            {LEVEL_META[level].label}
          </button>
        ))}
        <button
          type="button"
          aria-label="听玩法"
          onClick={() => void speakText("睁大眼睛看清楚，刚才一闪而过有几个图案？", "zh-CN")}
          className="inline-flex min-h-10 items-center gap-1 rounded-full border-2 border-[#2B241E] bg-[#FEF6E0] px-3 py-1 text-xs font-extrabold"
        >
          <Volume2 className="h-4 w-4 text-[#D96B43]" /> 听玩法
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <span className="text-[11px] font-extrabold text-[#68594B]">闪速：</span>
        {SPEED_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            aria-pressed={speedKey === opt.key}
            onClick={() => {
              playTapPop();
              setSpeedKey(opt.key);
            }}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${
              speedKey === opt.key
                ? "border-[#2B241E] bg-[#2B241E] text-[#F6D58E]"
                : "border-[#2B241E]/25 bg-[#FAF6EE] text-[#68594B]"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <LabRoundBanner completedCount={roundItems.length} solved={solved} completedRounds={completedRounds} />

      <FlashCardStage
        problem={problem}
        loadError={loadError}
        visible={visible}
        solved={solved}
        keepOpenForScaffold={keepOpenForScaffold}
        flashNonce={flashNonce}
        flashMs={flashMs}
        onRetryLoad={() => loadNext(activeDiff)}
        onFlashAgain={() => {
          playTapPop();
          setVisible(true);
          setReplayed(true);
          setWrongAns(null);
          setFlashNonce((n) => n + 1);
        }}
      />

      {feedback && (
        <div className={`animate-pop flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold sm:text-base ${solved ? "bg-[#EBF7F0] text-[#388660]" : "bg-[#FFF5EE] text-[#D96B43]"}`}>
          {solved && <Sparkles className="h-4 w-4 shrink-0" />}
          <span>{feedback}</span>
        </div>
      )}

      <div className={`grid w-full max-w-md gap-2.5 ${activeDiff === 3 ? "grid-cols-5" : "grid-cols-3"}`}>
        {Array.from({ length: meta.count }, (_, i) => i + meta.firstKey).map((num) => {
          const val = String(num);
          const isRight = solved && problem?.expected_answer === val;
          const isWrong = wrongAns === val;
          return (
            <button
              key={num}
              type="button"
              disabled={solved || !problem || Boolean(loadError)}
              onClick={() => handlePickNumber(num)}
              className={`flex h-14 items-center justify-center rounded-2xl border-2 border-[#2B241E] text-xl font-extrabold shadow-xs transition active:scale-95 disabled:opacity-45 sm:text-2xl ${isRight ? "scale-105 bg-[#388660] text-white" : isWrong ? "animate-shake border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]" : "bg-[#FFFDF8] text-[#2B241E] hover:bg-[#F6D58E]"}`}
            >
              {num}
            </button>
          );
        })}
      </div>

      {solved && (
        <button
          type="button"
          onClick={() => {
            if (roundDone) {
              playFanfare();
              onBonusStar?.(`完成快闪识数第 ${completedRounds + 1} 轮满贯`, `flash_round:${childId}:${new Date().toISOString().slice(0, 10)}:${completedRounds + 1}`);
              setShowSummary(true);
              void speakText(FLASH_ROUND_DONE_VOICE_ZH, "zh-CN", { style: "story_zh" });
            } else {
              playTapPop();
              loadNext(activeDiff);
            }
          }}
          className={`animate-pop rounded-full border-2 border-[#2B241E] px-8 py-3.5 text-base font-extrabold shadow-sm transition hover:scale-105 active:scale-95 ${roundDone ? "bg-[#F6D58E] text-[#2B241E]" : "bg-[#388660] text-white"}`}
        >
          {roundDone ? `完成本轮 ${FLASH_ROUND_SIZE} 题 · 领整轮星 →` : `下一题快闪（还差 ${Math.max(0, FLASH_ROUND_SIZE - roundItems.length)} 题）→`}
        </button>
      )}
    </div>
  );
}

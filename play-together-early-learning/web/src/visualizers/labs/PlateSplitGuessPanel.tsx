import { Eye, EyeOff, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playFanfare, playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import type { MathProblem } from "../../types/api";
import { InlineRetryCard } from "../InlineRetryCard";
import { TokenIllustration } from "../SvgIcons";
import { FlashRoundSummaryCard } from "./FlashRoundSummaryCard";
import {
  FLASH_ROUND_SIZE,
  type FlashRoundItem,
  isFlashRoundComplete,
  recordFlashSolved,
  summarizeFlashRound,
} from "./flashRoundProgress";
import { LabRoundBanner } from "./labRoundBanner";

interface Props {
  childId: string;
  rangeMode: "basic" | "teen";
  onStarEarned: () => void;
  onRestBack?: () => void;
  onFeedback: (msg: string) => void;
}

export function PlateSplitGuessPanel({
  childId,
  rangeMode,
  onStarEarned,
  onRestBack,
  onFeedback,
}: Props): ReactElement {
  const [problem, setProblem] = useState<MathProblem | null>(null);
  const [loadError, setLoadError] = useState("");
  const [wrongCount, setWrongCount] = useState(0);
  const [wrongAns, setWrongAns] = useState<string | null>(null);
  const [solved, setSolved] = useState(false);
  const [roundItems, setRoundItems] = useState<FlashRoundItem[]>([]);
  const [completedRounds, setCompletedRounds] = useState(0);
  const [showSummary, setShowSummary] = useState(false);
  const reqSeqRef = useRef(0);
  const lastAnsRef = useRef("");

  const loadNext = useCallback(() => {
    const seq = reqSeqRef.current + 1;
    reqSeqRef.current = seq;
    stopSpeaking();
    setProblem(null);
    setLoadError("");
    setWrongCount(0);
    setWrongAns(null);
    setSolved(false);
    const diff: 1 | 2 | 3 = rangeMode === "teen" ? 3 : 2;
    apiClient
      .getMathLabChallenge(childId, "plate_split", diff, {
        excludeAnswer: lastAnsRef.current || undefined,
      })
      .then((prob) => {
        if (reqSeqRef.current !== seq) return;
        lastAnsRef.current = prob.expected_answer;
        setProblem(prob);
        void speakText(prob.prompt_zh, "zh-CN");
      })
      .catch((err: unknown) => {
        if (reqSeqRef.current === seq) {
          setLoadError(err instanceof Error ? err.message : "魔术分盘加载失败，请重试");
        }
      });
  }, [childId, rangeMode]);

  useEffect(() => {
    setRoundItems([]);
    setShowSummary(false);
    loadNext();
    return () => {
      reqSeqRef.current += 1;
      stopSpeaking();
    };
  }, [loadNext]);

  const handleGuess = (n: number) => {
    if (!problem || solved) return;
    const expected = Number(problem.expected_answer);
    const attemptNumber = wrongCount + 1;
    if (n === expected) {
      playSuccessChime();
      setSolved(true);
      setWrongAns(null);
      const spec = problem.visual_spec;
      const msg = `掀开魔法布！右盘果然藏着 ${expected} 个，${spec.part_a} + ${expected} = ${spec.whole}！`;
      onFeedback(msg);
      setRoundItems((prev) =>
        recordFlashSolved(prev, {
          problemId: problem.problem_id,
          answer: String(expected),
          iconKey: spec.icon_key,
          firstTry: wrongCount === 0,
        }),
      );
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "plate_split",
        correct: true,
        attemptNumber,
        detailNote: `guess_${spec.whole}=${spec.part_a}+${expected}`,
      });
    } else {
      playGentleNudge();
      setWrongCount(attemptNumber);
      setWrongAns(String(n));
      const msg = `差点就猜对啦！从左盘的 ${problem.visual_spec.part_a} 接着往后数到 ${problem.visual_spec.whole} 看看差几个？`;
      onFeedback(msg);
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "plate_split",
        correct: false,
        attemptNumber,
        detailNote: `miss_guess_${problem.visual_spec.whole}`,
      });
    }
  };

  if (showSummary) {
    return (
      <FlashRoundSummaryCard
        summary={summarizeFlashRound(roundItems, completedRounds + 1)}
        difficultyLabel={rangeMode === "teen" ? "魔术遮盖 11–20" : "魔术遮盖 4–10"}
        metricLabel="一次猜中"
        onRestBack={onRestBack}
        onNextRound={() => {
          setCompletedRounds((c) => c + 1);
          setRoundItems([]);
          setShowSummary(false);
          loadNext();
        }}
      />
    );
  }

  if (loadError) {
    return <InlineRetryCard message={loadError} onRetry={loadNext} />;
  }
  if (!problem) {
    return <p className="py-10 font-bold text-[#68594B]">正在施展魔术盖盘...</p>;
  }

  const spec = problem.visual_spec;
  const maxKey = spec.whole > 10 ? Math.max(12, spec.part_b + 3) : Math.max(9, spec.whole - 1);
  const keys = Array.from({ length: maxKey }, (_, i) => i + 1);
  const roundDone = isFlashRoundComplete(roundItems);

  return (
    <div className="flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 sm:p-6">
      <LabRoundBanner completedCount={roundItems.length} solved={solved} completedRounds={completedRounds} />

      <div className="flex items-center gap-2.5 text-center">
        <span className="rounded-2xl bg-[#F3EAD8] px-5 py-1.5 text-2xl font-extrabold text-[#2B241E]">
          {spec.whole} = {spec.part_a} + {solved ? spec.part_b : "?"}
        </span>
        <button
          type="button"
          aria-label="再听一遍"
          onClick={() => void speakText(problem.prompt_zh, "zh-CN")}
          className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]"
        >
          <Volume2 className="h-5 w-5" />
        </button>
      </div>

      <div className="grid w-full max-w-lg grid-cols-2 gap-3 sm:gap-4">
        <div className="flex min-h-[150px] flex-col items-center justify-between rounded-3xl border-2 border-[#D96B43]/50 bg-[#FFF9F2] p-3">
          <span className="text-xs font-extrabold text-[#D96B43]">左盘看得见：{spec.part_a} 个</span>
          <div className="flex flex-wrap justify-center gap-1.5 py-2">
            {Array.from({ length: spec.part_a }, (_, idx) => (
              <TokenIllustration key={idx} iconKey={spec.icon_key} size={spec.part_a > 9 ? 28 : 36} />
            ))}
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#68594B]">
            <Eye className="h-3.5 w-3.5" /> 共 {spec.whole} 个
          </span>
        </div>

        <div
          className={`flex min-h-[150px] flex-col items-center justify-between rounded-3xl border-2 p-3 transition ${
            solved ? "border-[#388660] bg-[#EBF7F0]" : "border-dashed border-[#2F72B0] bg-[#DCEAF7]"
          }`}
        >
          <span className="text-xs font-extrabold text-[#204E7A]">
            {solved ? `右盘揭晓：${spec.part_b} 个` : "魔法罩盖住啦！"}
          </span>
          {solved ? (
            <div className="flex flex-wrap justify-center gap-1.5 py-2">
              {Array.from({ length: spec.part_b }, (_, idx) => (
                <TokenIllustration key={idx} iconKey={spec.icon_key} size={spec.part_b > 9 ? 28 : 36} />
              ))}
            </div>
          ) : (
            <div className="my-auto flex flex-col items-center gap-1 text-[#204E7A]">
              <EyeOff className="h-9 w-9" />
              <span className="text-3xl font-extrabold">?</span>
            </div>
          )}
          <span className="text-[11px] font-bold text-[#204E7A]">猜猜藏了几个</span>
        </div>
      </div>

      <div className="grid w-full max-w-md grid-cols-5 gap-2 sm:grid-cols-6">
        {keys.map((n) => {
          const isRight = solved && n === spec.part_b;
          const isWrong = wrongAns === String(n);
          return (
            <button
              key={n}
              type="button"
              disabled={solved}
              onClick={() => handleGuess(n)}
              className={`flex h-12 items-center justify-center rounded-xl border-2 border-[#2B241E] text-lg font-extrabold transition active:scale-95 ${
                isRight
                  ? "scale-105 bg-[#388660] text-white"
                  : isWrong
                    ? "animate-shake border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]"
                    : "bg-[#FFFDF8] hover:bg-[#F6D58E]"
              }`}
            >
              {n}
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
              setShowSummary(true);
            } else {
              playTapPop();
              loadNext();
            }
          }}
          className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-3 text-base font-extrabold text-white"
        >
          {roundDone ? `完成本轮 ${FLASH_ROUND_SIZE} 题 · 看小结 →` : "再来一局魔术遮盖 →"}
        </button>
      )}
    </div>
  );
}

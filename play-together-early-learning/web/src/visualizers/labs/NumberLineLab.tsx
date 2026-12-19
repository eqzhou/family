import { ArrowLeft, ArrowRight, CheckCircle2, Compass, RotateCcw, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playFanfare, playGentleNudge, playMarimbaStep, playSuccessChime, playTapPop } from "../../speech/soundEffects";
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
import { NumberLineEstimatePanel } from "./NumberLineEstimatePanel";
import { type HopSegment, NumberLineTrack } from "./NumberLineTrack";

interface Props {
  childId: string;
  onStarEarned: () => void;
  onRestBack?: () => void;
}

export function NumberLineLab({ childId, onStarEarned, onRestBack }: Props): ReactElement {
  const [mode, setMode] = useState<"hop" | "estimate">("hop");
  const [difficulty, setDifficulty] = useState<1 | 2>(1);
  const [problem, setProblem] = useState<MathProblem | null>(null);
  const [frogPos, setFrogPos] = useState<number>(0);
  const [segments, setSegments] = useState<HopSegment[]>([]);
  const [hopAnimKey, setHopAnimKey] = useState<number>(0);
  const [solved, setSolved] = useState(false);
  const [wrongCount, setWrongCount] = useState(0);
  const [showHopHint, setShowHopHint] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [feedbackTone, setFeedbackTone] = useState<"ok" | "retry">("ok");
  const [loadError, setLoadError] = useState("");
  const [roundItems, setRoundItems] = useState<FlashRoundItem[]>([]);
  const [completedRounds, setCompletedRounds] = useState(0);
  const [showSummary, setShowSummary] = useState(false);
  const tickRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const reqSeqRef = useRef(0);
  const lastAnswerRef = useRef("");
  const initializedRef = useRef(false);
  const lineMax = difficulty === 1 ? 10 : 20;

  const loadHopProblem = useCallback(
    (diff?: 1 | 2) => {
      const seq = reqSeqRef.current + 1;
      reqSeqRef.current = seq;
      stopSpeaking();
      setProblem(null);
      setLoadError("");
      setSolved(false);
      setWrongCount(0);
      setShowHopHint(false);
      setSegments([]);
      setFeedback("");
      setFeedbackTone("ok");
      apiClient
        .getMathLabChallenge(childId, "number_line", diff, {
          excludeAnswer: lastAnswerRef.current || undefined,
        })
        .then((prob) => {
          if (reqSeqRef.current !== seq) return;
          if (!initializedRef.current && prob.recommended_difficulty) {
            initializedRef.current = true;
            const rec: 1 | 2 = prob.recommended_difficulty >= 2 ? 2 : 1;
            if (rec !== difficulty) {
              setDifficulty(rec);
              return;
            }
          }
          lastAnswerRef.current = prob.expected_answer;
          setProblem(prob);
          setFrogPos(prob.visual_spec.line_start ?? 3);
          void speakText(prob.prompt_zh, "zh-CN");
        })
        .catch((err: unknown) => {
          if (reqSeqRef.current === seq) {
            setLoadError(err instanceof Error ? err.message : "数轴荷叶加载失败，请重试");
          }
        });
    },
    [childId, difficulty],
  );

  useEffect(() => {
    if (mode === "hop") {
      setRoundItems([]);
      setShowSummary(false);
      loadHopProblem(initializedRef.current ? difficulty : undefined);
    }
    return () => {
      reqSeqRef.current += 1;
      stopSpeaking();
    };
  }, [mode, difficulty, loadHopProblem]);

  useEffect(() => {
    const el = tickRefs.current[frogPos];
    if (el && lineMax > 10) el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [frogPos, lineMax]);

  const moveFrogTo = (nextPos: number) => {
    if (solved || !problem) return;
    const maxV = problem.visual_spec.line_max ?? 10;
    const clamped = Math.max(0, Math.min(maxV, nextPos));
    if (clamped === frogPos) return;
    setSegments((prev) => [...prev.slice(-7), { from: frogPos, to: clamped }]);
    setFrogPos(clamped);
    setHopAnimKey((k) => k + 1);
    playMarimbaStep(clamped);
    void speakText(String(clamped), "zh-CN");
  };

  const recordWin = (msg: string, attemptNumber: number) => {
    if (!problem) return;
    playSuccessChime();
    setSolved(true);
    setFeedbackTone("ok");
    setFeedback(msg);
    setRoundItems((prev) =>
      recordFlashSolved(prev, {
        problemId: problem.problem_id,
        answer: problem.expected_answer,
        iconKey: "frog",
        firstTry: wrongCount === 0,
      }),
    );
    onStarEarned();
    void speakText(msg, "zh-CN");
    apiClient.recordMathLabPracticeSafe(childId, {
      skillId: "number_line_hop",
      correct: true,
      attemptNumber,
      detailNote: `${problem.visual_spec.line_question_kind ?? "target"}:${problem.equation_display}`,
    });
  };

  const handleCheckHop = () => {
    if (!problem || solved) return;
    const qKind = problem.visual_spec.line_question_kind ?? "target";
    const expected = Number(problem.expected_answer);
    const start = problem.visual_spec.line_start ?? 0;
    const target = problem.visual_spec.line_target ?? expected;
    const attemptNumber = wrongCount + 1;
    const ok = qKind === "missing_delta" ? frogPos === target : frogPos === expected;
    if (ok) {
      const msg =
        qKind === "missing_delta"
          ? `找到啦！从 ${start} 到 ${target} 一共跳了 ${expected} 步！`
          : `跳得太准啦！最后正好落在 ${expected}！`;
      recordWin(msg, attemptNumber);
    } else {
      playGentleNudge();
      setWrongCount((c) => c + 1);
      setFeedbackTone("retry");
      const hint =
        qKind === "missing_delta"
          ? `现在停在 ${frogPos}，试着让小青蛙跳到目标 ${target} 再数跳了几步！`
          : `现在停在 ${frogPos}，再核对一下起点 ${start} 和每一步跳的方向哦！`;
      setFeedback(hint);
      void speakText(hint, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "number_line_hop",
        correct: false,
        attemptNumber,
      });
    }
  };

  const handlePickDelta = (deltaChoice: number) => {
    if (!problem || solved) return;
    const expected = Number(problem.expected_answer);
    const start = problem.visual_spec.line_start ?? 0;
    const target = problem.visual_spec.line_target ?? start;
    const attemptNumber = wrongCount + 1;
    if (deltaChoice === expected) {
      setFrogPos(target);
      setSegments([{ from: start, to: target }]);
      recordWin(`步数算得真准！从 ${start} 跳到 ${target} 正好是 ${expected} 步！`, attemptNumber);
    } else {
      playGentleNudge();
      setWrongCount((c) => c + 1);
      setFeedbackTone("retry");
      setFeedback(`再数一数 ${start} 和 ${target} 中间相差几格哦，也可以点荷叶跳过去数！`);
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "number_line_hop",
        correct: false,
        attemptNumber,
      });
    }
  };

  const roundDone = isFlashRoundComplete(roundItems);
  const hopMax = problem?.visual_spec.line_max ?? 10;
  const startTick = problem?.visual_spec.line_start ?? 0;
  const qKind = problem?.visual_spec.line_question_kind ?? "target";
  const netSteps = frogPos - startTick;

  if (mode === "hop" && showSummary) {
    return (
      <FlashRoundSummaryCard
        summary={summarizeFlashRound(roundItems, completedRounds + 1)}
        difficultyLabel={`数轴 0–${lineMax}`}
        metricLabel="一次跳准"
        onRestBack={onRestBack}
        onNextRound={() => {
          setCompletedRounds((c) => c + 1);
          setRoundItems([]);
          setShowSummary(false);
          loadHopProblem(difficulty);
        }}
      />
    );
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" onClick={() => { playTapPop(); if (mode !== "hop") stopSpeaking(); setMode("hop"); }} className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${mode === "hop" ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]" : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"}`}>
          <TokenIllustration iconKey="frog" size={20} /> 青蛙跳步加减
        </button>
        <button type="button" onClick={() => { playTapPop(); if (mode !== "estimate") stopSpeaking(); setMode("estimate"); }} className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${mode === "estimate" ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]" : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"}`}>
          <Compass className="h-4 w-4 text-[#D96B43]" /> 无刻度估位置
        </button>
        {mode === "hop" && (
          <button type="button" onClick={() => { playTapPop(); stopSpeaking(); setDifficulty((d) => (d === 1 ? 2 : 1)); }} className="rounded-full border border-[#2B241E]/30 bg-[#FAF6EE] px-3.5 py-1.5 text-xs font-extrabold text-[#68594B]">
            范围 0–{lineMax}（切换）
          </button>
        )}
      </div>

      {mode === "estimate" ? (
        <NumberLineEstimatePanel childId={childId} initialLineMax={lineMax} onStarEarned={onStarEarned} onRestBack={onRestBack} onFeedback={(msg, isRetry) => { setFeedback(msg); setFeedbackTone(isRetry ? "retry" : "ok"); }} />
      ) : loadError ? (
        <InlineRetryCard message={loadError} onRetry={() => loadHopProblem(difficulty)} />
      ) : !problem ? (
        <p className="py-10 font-bold text-[#68594B]">正在布置数轴荷叶...</p>
      ) : (
        <div className="flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 sm:p-6">
          <LabRoundBanner completedCount={roundItems.length} solved={solved} completedRounds={completedRounds} />
          <div className="flex flex-wrap items-center justify-center gap-3 text-center">
            <span className="rounded-2xl bg-[#F3EAD8] px-5 py-1.5 text-2xl font-extrabold text-[#2B241E]">{problem.equation_display}</span>
            <button type="button" aria-label="再听一遍题目" onClick={() => void speakText(problem.prompt_zh, "zh-CN")} className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]">
              <Volume2 className="h-5 w-5" />
            </button>
          </div>
          <p className="text-center text-sm font-bold text-[#68594B]">{problem.prompt_zh}</p>
          <NumberLineTrack hopMax={hopMax} startTick={startTick} frogPos={frogPos} hopAnimKey={hopAnimKey} solved={solved} segments={segments} targetHintTick={qKind === "missing_delta" ? problem.visual_spec.line_target ?? null : null} tickRefs={tickRefs} onSelectTick={moveFrogTo} />

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" disabled={solved || frogPos <= 0} onClick={() => moveFrogTo(frogPos - 1)} className="inline-flex items-center gap-1 rounded-2xl border-2 border-[#2B241E] bg-[#EBF3FA] px-4 py-2.5 text-sm font-extrabold disabled:opacity-40">
              <ArrowLeft className="h-4 w-4" /> -1
            </button>
            <button type="button" disabled={solved || frogPos >= hopMax} onClick={() => moveFrogTo(frogPos + 1)} className="inline-flex items-center gap-1 rounded-2xl border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-2.5 text-sm font-extrabold disabled:opacity-40">
              +1 <ArrowRight className="h-4 w-4" />
            </button>
            {hopMax >= 20 && (
              <>
                <button type="button" disabled={solved || frogPos < 5} onClick={() => moveFrogTo(frogPos - 5)} className="rounded-2xl border-2 border-[#2B241E]/70 bg-[#DCEAF7] px-3.5 py-2.5 text-sm font-extrabold text-[#204E7A] disabled:opacity-40">-5</button>
                <button type="button" disabled={solved || frogPos + 5 > hopMax} onClick={() => moveFrogTo(frogPos + 5)} className="rounded-2xl border-2 border-[#2B241E]/70 bg-[#DDF2E5] px-3.5 py-2.5 text-sm font-extrabold text-[#225C3E] disabled:opacity-40">+5</button>
                <button type="button" disabled={solved || frogPos + 10 > hopMax} onClick={() => moveFrogTo(frogPos + 10)} className="rounded-2xl border-2 border-[#2B241E]/70 bg-[#FEF6E0] px-3.5 py-2.5 text-sm font-extrabold text-[#7D520A] disabled:opacity-40">+10</button>
                <button type="button" disabled={solved || frogPos === 10} onClick={() => moveFrogTo(10)} className="rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] px-3.5 py-2.5 text-xs font-extrabold text-[#9C441F] disabled:opacity-40">先跳到 10</button>
              </>
            )}
            <button type="button" disabled={solved || frogPos === startTick} onClick={() => { playTapPop(); setFrogPos(startTick); setSegments([]); }} className="inline-flex items-center gap-1 rounded-2xl border border-[#2B241E]/30 bg-[#FAF6EE] px-3 py-2.5 text-xs font-bold disabled:opacity-40">
              <RotateCcw className="h-3.5 w-3.5" /> 回起点
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <p className="rounded-xl bg-[#FAF6EE] px-4 py-1.5 text-xs font-extrabold text-[#68594B]">
              {solved || wrongCount > 0 || (difficulty === 1 && showHopHint)
                ? `从 ${startTick} 净跳了 ${netSteps >= 0 ? `+${netSteps}` : netSteps} 步 → 停在 ${frogPos}`
                : `起点 ${startTick}，现在停在 ${frogPos}（试试分段大跳弧吧！）`}
            </p>
            {!solved && wrongCount === 0 && difficulty === 1 && (
              <button type="button" onClick={() => setShowHopHint((v) => !v)} className="rounded-full border border-[#2B241E]/25 bg-white px-3 py-1 text-xs font-extrabold text-[#68594B]">
                {showHopHint ? "隐藏提示" : "提示"}
              </button>
            )}
          </div>

          {qKind === "missing_delta" && !solved && (
            <div className="grid w-full max-w-sm grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((d) => (
                <button key={d} type="button" onClick={() => handlePickDelta(d)} className="flex h-11 items-center justify-center rounded-xl border-2 border-[#2B241E] bg-[#FFFDF8] text-base font-extrabold hover:bg-[#F6D58E]">
                  {d}
                </button>
              ))}
            </div>
          )}

          {!solved ? (
            <button type="button" onClick={handleCheckHop} className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-3 text-base font-extrabold text-white active:scale-95">
              <CheckCircle2 className="h-5 w-5" />
              {qKind === "missing_delta" ? `跳到 ${frogPos} 核对步数` : `停在 ${frogPos}，检查答案！`}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (roundDone) {
                  playFanfare();
                  setShowSummary(true);
                } else {
                  playTapPop();
                  loadHopProblem(difficulty);
                }
              }}
              className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-3 text-base font-extrabold text-white active:scale-95"
            >
              {roundDone ? `完成本轮 ${FLASH_ROUND_SIZE} 题 · 看小结 →` : "下一道跳跳蛙 →"}
            </button>
          )}
        </div>
      )}

      {feedback && (
        <div className={`animate-pop flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${feedbackTone === "ok" ? "bg-[#EBF7F0] text-[#225C3E]" : "bg-[#FFF5EE] text-[#D96B43]"}`}>
          <Sparkles className={`h-4 w-4 shrink-0 ${feedbackTone === "ok" ? "text-[#388660]" : "text-[#D96B43]"}`} />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
}

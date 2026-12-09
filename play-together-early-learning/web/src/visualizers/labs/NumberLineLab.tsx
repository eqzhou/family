import { ArrowLeft, ArrowRight, CheckCircle2, Compass, RotateCcw, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playGentleNudge, playMarimbaStep, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import type { MathProblem } from "../../types/api";
import { InlineRetryCard } from "../InlineRetryCard";
import { TokenIllustration } from "../SvgIcons";
import { NumberLineEstimatePanel } from "./NumberLineEstimatePanel";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

export function NumberLineLab({ childId, onStarEarned }: Props): ReactElement {
  const [mode, setMode] = useState<"hop" | "estimate">("hop");
  const [difficulty, setDifficulty] = useState<1 | 2>(1);
  const [problem, setProblem] = useState<MathProblem | null>(null);
  const [frogPos, setFrogPos] = useState<number>(0);
  const [hopAnimKey, setHopAnimKey] = useState<number>(0);
  const [solved, setSolved] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [loadError, setLoadError] = useState("");
  const tickRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const reqSeqRef = useRef(0);

  const lineMax = difficulty === 1 ? 10 : 20;

  const loadHopProblem = useCallback(
    (diff: 1 | 2) => {
      const seq = reqSeqRef.current + 1;
      reqSeqRef.current = seq;
      stopSpeaking();
      setLoadError("");
      setSolved(false);
      setFeedback("");
      apiClient
        .getMathLabChallenge(childId, "number_line", diff)
        .then((prob) => {
          if (reqSeqRef.current !== seq) return;
          const start = prob.visual_spec.line_start ?? 3;
          setProblem(prob);
          setFrogPos(start);
          void speakText(prob.prompt_zh, "zh-CN");
        })
        .catch((err: unknown) => {
          if (reqSeqRef.current === seq) {
            setLoadError(err instanceof Error ? err.message : "数轴荷叶加载失败，请重试");
          }
        });
    },
    [childId],
  );

  useEffect(() => {
    stopSpeaking();
    if (mode === "hop") {
      loadHopProblem(difficulty);
    }
    return () => {
      reqSeqRef.current += 1;
      stopSpeaking();
    };
  }, [mode, difficulty, loadHopProblem]);

  // Keep frog centered on narrow mobile screens when using 0..20 line
  useEffect(() => {
    const el = tickRefs.current[frogPos];
    if (el && lineMax > 10) {
      el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [frogPos, lineMax]);

  const moveFrogTo = (nextPos: number) => {
    if (solved || !problem) return;
    const maxV = problem.visual_spec.line_max ?? 10;
    const clamped = Math.max(0, Math.min(maxV, nextPos));
    if (clamped === frogPos) return;
    setFrogPos(clamped);
    setHopAnimKey((k) => k + 1);
    playMarimbaStep(clamped);
    void speakText(String(clamped), "zh-CN");
  };

  const handleCheckHop = () => {
    if (!problem || solved) return;
    const expected = Number(problem.expected_answer);
    const start = problem.visual_spec.line_start ?? 0;
    const delta = problem.visual_spec.line_delta ?? 0;
    if (frogPos === expected) {
      playSuccessChime();
      setSolved(true);
      const msg = `跳得太准啦！从 ${start} ${delta >= 0 ? "往前" : "往回"}跳 ${Math.abs(delta)} 步，正好落在 ${expected}！`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "number_line_hop",
        correct: true,
        detailNote: problem.equation_display,
      });
    } else {
      playGentleNudge();
      const hint = `现在停在 ${frogPos}，检查一下从 ${start} ${delta >= 0 ? "向右" : "向左"}一共跳满 ${Math.abs(delta)} 步了吗？`;
      setFeedback(hint);
      void speakText(hint, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "number_line_hop",
        correct: false,
      });
    }
  };

  const hopMax = problem?.visual_spec.line_max ?? 10;
  const startTick = problem?.visual_spec.line_start ?? 0;
  const netSteps = frogPos - startTick;
  const hopTicks = Array.from({ length: hopMax + 1 }, (_, i) => i);
  const startPct = (startTick / hopMax) * 100;
  const curPct = (frogPos / hopMax) * 100;

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setMode("hop");
          }}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            mode === "hop"
              ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
              : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
          }`}
        >
          <TokenIllustration iconKey="frog" size={20} /> 青蛙跳步加减
        </button>
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setMode("estimate");
          }}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            mode === "estimate"
              ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
              : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
          }`}
        >
          <Compass className="h-4 w-4 text-[#D96B43]" /> 无刻度估位置
        </button>
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setDifficulty((d) => (d === 1 ? 2 : 1));
          }}
          className="rounded-full border border-[#2B241E]/30 bg-[#FAF6EE] px-3.5 py-1.5 text-xs font-extrabold text-[#68594B]"
        >
          范围 0–{lineMax}（点我切换）
        </button>
      </div>

      {mode === "estimate" ? (
        <NumberLineEstimatePanel
          childId={childId}
          lineMax={lineMax}
          onStarEarned={onStarEarned}
          onFeedback={setFeedback}
        />
      ) : loadError ? (
        <InlineRetryCard message={loadError} onRetry={() => loadHopProblem(difficulty)} />
      ) : !problem ? (
        <p className="py-10 font-bold text-[#68594B]">正在布置数轴荷叶...</p>
      ) : (
        <div className="flex w-full flex-col items-center gap-5 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-center gap-3 text-center">
            <span className="rounded-2xl bg-[#F3EAD8] px-5 py-1.5 text-2xl font-extrabold text-[#2B241E]">
              {problem.equation_display}
            </span>
            <button
              type="button"
              aria-label="再听一遍题目"
              onClick={() => void speakText(problem.prompt_zh, "zh-CN")}
              className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]"
            >
              <Volume2 className="h-5 w-5" />
            </button>
          </div>
          <p className="text-center text-sm font-bold text-[#68594B]">{problem.prompt_zh}</p>

          <div className="w-full overflow-x-auto pb-2 pt-14">
            <div
              className={`relative mx-auto px-4 ${
                hopMax > 10 ? "min-w-[600px] max-w-2xl" : "w-full max-w-xl"
              }`}
            >
              {/* Curved SVG rainbow jump arc from start to current position */}
              {netSteps !== 0 && (
                <svg
                  viewBox="0 0 100 24"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-x-4 -top-8 h-9 w-[calc(100%-32px)] overflow-visible"
                >
                  <path
                    d={`M ${startPct} 22 Q ${(startPct + curPct) / 2} 2 ${curPct} 22`}
                    fill="none"
                    stroke={netSteps > 0 ? "#388660" : "#2F72B0"}
                    strokeWidth="1.6"
                    strokeDasharray="2.5 1.8"
                  />
                </svg>
              )}

              {/* Bouncing watercolor frog */}
              <div
                key={`frog-${hopAnimKey}`}
                className="animate-frog-hop pointer-events-none absolute -top-12 -translate-x-1/2 transition-all duration-200"
                style={{ left: `calc(16px + (100% - 32px) * ${frogPos / hopMax})` }}
              >
                <TokenIllustration iconKey="frog" size={46} />
              </div>

              <div className="h-2 w-full rounded-full bg-[#2B241E]/20" />

              <div className="relative -mt-3 flex items-start justify-between">
                {hopTicks.map((tick) => {
                  const isLandmark = tick === 0 || tick % 5 === 0;
                  const isStart = tick === startTick;
                  const isCur = tick === frogPos;
                  const inSpan =
                    (tick >= startTick && tick <= frogPos) ||
                    (tick <= startTick && tick >= frogPos);
                  return (
                    <button
                      key={tick}
                      ref={(el) => {
                        tickRefs.current[tick] = el;
                      }}
                      type="button"
                      disabled={solved}
                      onClick={() => moveFrogTo(tick)}
                      className="flex flex-col items-center gap-1 focus:outline-none"
                    >
                      <span
                        className={`h-4 w-4 rounded-full border-2 transition ${
                          isCur
                            ? "scale-125 border-[#2B241E] bg-[#388660]"
                            : isStart
                              ? "border-[#2B241E] bg-[#F6D58E]"
                              : inSpan
                                ? "border-[#388660] bg-[#EBF7F0]"
                                : isLandmark
                                  ? "border-[#2B241E] bg-[#FFFDF8]"
                                  : "border-[#2B241E]/40 bg-white"
                        }`}
                      />
                      <span
                        className={`text-xs font-extrabold ${
                          isCur
                            ? "text-[#388660]"
                            : isLandmark
                              ? "text-[#2B241E]"
                              : "text-[#68594B]"
                        }`}
                      >
                        {tick}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={solved || frogPos <= 0}
              onClick={() => moveFrogTo(frogPos - 1)}
              className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-[#2B241E] bg-[#EBF3FA] px-5 py-3 text-base font-extrabold text-[#2B241E] active:scale-95 disabled:opacity-40"
            >
              <ArrowLeft className="h-5 w-5" /> 往回跳 1 步
            </button>
            <button
              type="button"
              disabled={solved || frogPos >= hopMax}
              onClick={() => moveFrogTo(frogPos + 1)}
              className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-[#2B241E] bg-[#F6D58E] px-5 py-3 text-base font-extrabold text-[#2B241E] active:scale-95 disabled:opacity-40"
            >
              往前跳 1 步 <ArrowRight className="h-5 w-5" />
            </button>
            <button
              type="button"
              disabled={solved || frogPos === startTick}
              onClick={() => {
                playTapPop();
                setFrogPos(startTick);
              }}
              className="inline-flex items-center gap-1 rounded-2xl border border-[#2B241E]/30 bg-[#FAF6EE] px-3.5 py-3 text-xs font-bold disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4" /> 回起点
            </button>
          </div>

          <p className="rounded-xl bg-[#FAF6EE] px-4 py-1.5 text-xs font-extrabold text-[#68594B] sm:text-sm">
            {netSteps === 0
              ? `站在起点 ${startTick}，准备起跳！`
              : netSteps > 0
                ? `从 ${startTick} 向右跳了 ${netSteps} 步 → 停在 ${frogPos}`
                : `从 ${startTick} 向左跳了 ${Math.abs(netSteps)} 步 → 停在 ${frogPos}`}
          </p>

          {!solved ? (
            <button
              type="button"
              onClick={handleCheckHop}
              className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-3 text-base font-extrabold text-white active:scale-95"
            >
              <CheckCircle2 className="h-5 w-5" /> 停在 {frogPos}，检查答案！
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                playTapPop();
                loadHopProblem(difficulty);
              }}
              className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-3 text-base font-extrabold text-white active:scale-95"
            >
              下一道跳跳蛙 →
            </button>
          )}
        </div>
      )}

      {feedback && (
        <div className="animate-pop flex items-center gap-2 rounded-2xl bg-[#EBF7F0] px-5 py-3 text-center text-sm font-extrabold text-[#2B241E]">
          <Sparkles className="h-4 w-4 shrink-0 text-[#388660]" />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
}

import { Compass, Volume2 } from "lucide-react";
import { type PointerEvent, type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText } from "../../speech/speechBridge";
import { playFanfare, playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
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

const RANGE_OPTIONS = [10, 20, 50, 100] as const;
type EstimateRange = (typeof RANGE_OPTIONS)[number];

interface Props {
  childId: string;
  initialLineMax: number;
  onStarEarned: () => void;
  onRestBack?: () => void;
  onFeedback: (msg: string, isRetry?: boolean) => void;
}

function randomEstimateTarget(maxVal: number, excludeTarget?: number): number {
  const candidates: number[] = [];
  for (let i = 1; i < maxVal; i += 1) {
    if (i !== excludeTarget) candidates.push(i);
  }
  return candidates[Math.floor(Math.random() * candidates.length)] ?? Math.max(1, Math.floor(maxVal / 2));
}

function formatOffsetLabel(guess: number, target: number): string {
  const diff = Math.round(Math.abs(guess - target) * 10) / 10;
  if (diff === 0) return "正中靶心，一格不差！";
  const text = Number.isInteger(diff) ? String(diff) : diff.toFixed(1);
  return diff <= 2 ? `只差 ${text} 格！` : `相差 ${text} 格`;
}

export function NumberLineEstimatePanel({
  childId,
  initialLineMax,
  onStarEarned,
  onRestBack,
  onFeedback,
}: Props): ReactElement {
  const [lineMax, setLineMax] = useState<EstimateRange>(() => (initialLineMax >= 20 ? 20 : 10));
  const [estTarget, setEstTarget] = useState<number>(() => randomEstimateTarget(initialLineMax >= 20 ? 20 : 10));
  const [estGuess, setEstGuess] = useState<number | null>(null);
  const [estRevealed, setEstRevealed] = useState(false);
  const [showMidAnchor, setShowMidAnchor] = useState(true);
  const [roundItems, setRoundItems] = useState<FlashRoundItem[]>([]);
  const [completedRounds, setCompletedRounds] = useState(0);
  const [showSummary, setShowSummary] = useState(false);
  const draggingPointerRef = useRef<number | null>(null);
  const lastTargetRef = useRef<number | undefined>(undefined);
  const onFeedbackRef = useRef(onFeedback);
  onFeedbackRef.current = onFeedback;

  const loadEstimate = useCallback((maxV: EstimateRange, prevTarget?: number) => {
    const t = randomEstimateTarget(maxV, prevTarget ?? lastTargetRef.current);
    lastTargetRef.current = t;
    setEstTarget(t);
    setEstGuess(null);
    setEstRevealed(false);
    draggingPointerRef.current = null;
    onFeedbackRef.current("", false);
    void speakText(`小青蛙要跳到数字 ${t}，点一点绳子猜猜 ${t} 大概藏在哪里呀？`, "zh-CN");
  }, []);

  useEffect(() => {
    setRoundItems([]);
    setShowSummary(false);
    loadEstimate(lineMax);
  }, [lineMax, loadEstimate]);

  const updateGuessFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    if (estRevealed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const stepScale = lineMax >= 50 ? 1 : 10;
    const raw = ratio * lineMax;
    setEstGuess(stepScale === 1 ? Math.round(raw) : Math.round(raw * 10) / 10);
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (estRevealed) return;
    draggingPointerRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer
    }
    updateGuessFromPointer(e);
  };

  const handleRevealEstimate = () => {
    if (estGuess === null || estRevealed) return;
    setEstRevealed(true);
    const err = Math.abs(estGuess - estTarget);
    const goodThreshold = lineMax * 0.08;
    const okThreshold = lineMax * 0.16;
    const isHit = err <= okThreshold;
    const offsetLabel = formatOffsetLabel(estGuess, estTarget);
    const msg =
      err <= goodThreshold
        ? `神准小雷达！你猜在 ${estGuess}，${offsetLabel}`
        : isHit
          ? `很接近啦！${offsetLabel} 真正的 ${estTarget} 在绿旗位置！`
          : `看看刻度就知道啦！${offsetLabel} ${estTarget} 离 ${estTarget <= lineMax / 2 ? "0" : lineMax} 更近哦！`;
    onFeedbackRef.current(msg, !isHit);
    setRoundItems((prev) =>
      recordFlashSolved(prev, {
        problemId: `est-${lineMax}-${estTarget}-${prev.length}`,
        answer: String(estTarget),
        iconKey: "frog",
        firstTry: err <= goodThreshold,
      }),
    );
    if (isHit) {
      playSuccessChime();
      onStarEarned();
    } else {
      playGentleNudge();
    }
    void speakText(msg, "zh-CN");
    apiClient.recordMathLabPracticeSafe(childId, {
      skillId: "number_line_estimate",
      correct: isHit,
      attemptNumber: 1,
      detailNote: `est_0_${lineMax}:${estTarget}_vs_${estGuess}`,
    });
  };

  if (showSummary) {
    return (
      <FlashRoundSummaryCard
        summary={summarizeFlashRound(roundItems, completedRounds + 1)}
        difficultyLabel={`数轴估位 0–${lineMax}`}
        metricLabel="超神命中"
        onRestBack={onRestBack}
        onNextRound={() => {
          setCompletedRounds((c) => c + 1);
          setRoundItems([]);
          setShowSummary(false);
          loadEstimate(lineMax);
        }}
      />
    );
  }

  const tickStep = lineMax <= 20 ? 1 : lineMax === 50 ? 5 : 10;
  const ticks = Array.from({ length: Math.floor(lineMax / tickStep) + 1 }, (_, i) => i * tickStep);
  const roundDone = isFlashRoundComplete(roundItems);

  return (
    <div className="flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {RANGE_OPTIONS.map((rng) => (
          <button
            key={rng}
            type="button"
            aria-pressed={lineMax === rng}
            onClick={() => { playTapPop(); setLineMax(rng); }}
            className={`rounded-full border px-3 py-1 text-xs font-extrabold ${
              lineMax === rng ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]" : "border-[#2B241E]/25 bg-[#FAF6EE] text-[#68594B]"
            }`}
          >
            0–{rng}
          </button>
        ))}
      </div>

      <LabRoundBanner completedCount={roundItems.length} solved={estRevealed} completedRounds={completedRounds} />

      <div className="flex items-center gap-2 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF6E0] px-4 py-1 text-sm font-extrabold text-[#2B241E]">
          <Compass className="h-4 w-4 text-[#D96B43]" /> 把数字{" "}
          <span className="text-2xl text-[#D96B43]">{estTarget}</span> 放到绳子上！
        </span>
        <button
          type="button"
          aria-label="再听一遍题目"
          onClick={() => void speakText(`小青蛙要跳到数字 ${estTarget}，点一点绳子猜猜它在哪里？`, "zh-CN")}
          className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]"
        >
          <Volume2 className="h-4 w-4" />
        </button>
      </div>

      <div className="w-full max-w-xl px-4 pb-6 pt-12">
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={(e) => { if (draggingPointerRef.current === e.pointerId) updateGuessFromPointer(e); }}
          onPointerUp={(e) => { if (draggingPointerRef.current === e.pointerId) draggingPointerRef.current = null; }}
          onPointerCancel={(e) => { if (draggingPointerRef.current === e.pointerId) draggingPointerRef.current = null; }}
          className="relative flex h-12 cursor-pointer touch-none items-center"
        >
          <div className="h-3 w-full rounded-full border-2 border-[#2B241E] bg-[#FAF6EE]" />
          {!estRevealed && showMidAnchor && (
            <div className="pointer-events-none absolute left-1/2 top-8 -translate-x-1/2 text-center">
              <div className="mx-auto h-3 w-0.5 bg-[#2B241E]/40" />
              <span className="text-xs font-bold text-[#68594B]">中点 {lineMax / 2}</span>
            </div>
          )}
          {!estRevealed && (
            <>
              <span className="absolute -bottom-5 left-0 text-sm font-extrabold text-[#2B241E]">0</span>
              <span className="absolute -bottom-5 right-0 text-sm font-extrabold text-[#2B241E]">{lineMax}</span>
            </>
          )}
          {estRevealed && estGuess !== null && (
            <div
              className="pointer-events-none absolute top-4 h-4 rounded-full bg-[#D96B43]/30"
              style={{
                left: `${(Math.min(estGuess, estTarget) / lineMax) * 100}%`,
                width: `${(Math.abs(estGuess - estTarget) / lineMax) * 100}%`,
              }}
            />
          )}
          {estRevealed &&
            ticks.map((tick) => {
              const isMajor = tick === 0 || tick === lineMax || tick === lineMax / 2 || (lineMax <= 20 && tick % 5 === 0);
              return (
                <div key={tick} className="pointer-events-none absolute top-5 flex -translate-x-1/2 flex-col items-center" style={{ left: `${(tick / lineMax) * 100}%` }}>
                  <div className={isMajor ? "h-3.5 w-0.5 bg-[#D96B43]" : "h-2 w-px bg-[#2B241E]/40"} />
                  <span className={`mt-0.5 leading-none ${isMajor ? "text-[11px] font-extrabold text-[#D96B43]" : "text-[9px] font-bold text-[#68594B]"}`}>
                    {tick}
                  </span>
                </div>
              );
            })}
          {estGuess !== null && (
            <div className="pointer-events-none absolute -top-10 -translate-x-1/2 transition-all duration-100" style={{ left: `${(estGuess / lineMax) * 100}%` }}>
              <TokenIllustration iconKey="frog" size={44} />
            </div>
          )}
          {estRevealed && estGuess !== null && (
            <div className="pointer-events-none absolute -top-3 -translate-x-1/2" style={{ left: `${(estTarget / lineMax) * 100}%` }}>
              <div className="flex flex-col items-center">
                <span className="whitespace-nowrap rounded-lg bg-[#388660] px-2 py-0.5 text-[11px] font-extrabold text-white shadow-xs">
                  {estTarget}（{formatOffsetLabel(estGuess, estTarget)}）
                </span>
                <span className="h-5 w-1 rounded-full bg-[#388660]" />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={() => setShowMidAnchor((v) => !v)} className="rounded-full border border-[#2B241E]/25 bg-[#FAF6EE] px-3.5 py-1.5 text-xs font-bold text-[#68594B]">
          {showMidAnchor ? "隐藏中点提示" : `显示中点 ${lineMax / 2}`}
        </button>
        {!estRevealed ? (
          <button type="button" disabled={estGuess === null} onClick={handleRevealEstimate} className="rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-2.5 text-base font-extrabold text-white disabled:opacity-40">
            放好啦，揭晓刻度！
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
                loadEstimate(lineMax, estTarget);
              }
            }}
            className="rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-2.5 text-base font-extrabold text-white"
          >
            {roundDone ? `完成本轮 ${FLASH_ROUND_SIZE} 题 · 看精度小结 →` : "再估一个神秘数字 →"}
          </button>
        )}
      </div>
    </div>
  );
}

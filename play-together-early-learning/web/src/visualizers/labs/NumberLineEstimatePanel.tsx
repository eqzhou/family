import { Compass, Volume2 } from "lucide-react";
import { type PointerEvent, type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText } from "../../speech/speechBridge";
import { playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  childId: string;
  lineMax: number;
  onStarEarned: () => void;
  onFeedback: (msg: string, isRetry?: boolean) => void;
}

function randomEstimateTarget(maxVal: number): number {
  return Math.floor(Math.random() * (maxVal - 1)) + 1;
}

export function NumberLineEstimatePanel({
  childId,
  lineMax,
  onStarEarned,
  onFeedback,
}: Props): ReactElement {
  const [estTarget, setEstTarget] = useState<number>(() => randomEstimateTarget(lineMax));
  const [estGuess, setEstGuess] = useState<number | null>(null);
  const [estRevealed, setEstRevealed] = useState(false);
  const [showMidAnchor, setShowMidAnchor] = useState(true);
  const draggingPointerRef = useRef<number | null>(null);
  const onFeedbackRef = useRef(onFeedback);
  onFeedbackRef.current = onFeedback;

  const loadEstimate = useCallback((maxV: number) => {
    const t = randomEstimateTarget(maxV);
    setEstTarget(t);
    setEstGuess(null);
    setEstRevealed(false);
    draggingPointerRef.current = null;
    onFeedbackRef.current("", false);
    void speakText(
      `小青蛙要跳到数字 ${t}，点一点绳子猜猜 ${t} 大概藏在哪里呀？`,
      "zh-CN",
    );
  }, []);

  useEffect(() => {
    loadEstimate(lineMax);
  }, [lineMax, loadEstimate]);

  const updateGuessFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    if (estRevealed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setEstGuess(Math.round(ratio * lineMax * 10) / 10);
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

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (draggingPointerRef.current !== e.pointerId) return;
    updateGuessFromPointer(e);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (draggingPointerRef.current === e.pointerId) {
      draggingPointerRef.current = null;
    }
  };

  const handleRevealEstimate = () => {
    if (estGuess === null || estRevealed) return;
    setEstRevealed(true);
    const err = Math.abs(estGuess - estTarget);
    const goodThreshold = lineMax === 10 ? 1.0 : 1.8;
    const okThreshold = lineMax === 10 ? 1.8 : 3.0;
    const msg =
      err <= goodThreshold
        ? `神准小雷达！你猜在 ${estGuess.toFixed(1)}，真正的 ${estTarget} 就在这里！`
        : err <= okThreshold
          ? `很接近啦！真正的 ${estTarget} 在绿旗位置，记住它离 ${lineMax / 2} 和 ${lineMax} 的距离哦！`
          : `看看刻度就知道啦！${estTarget} 在绿旗位置，它离 ${estTarget <= lineMax / 2 ? "0" : lineMax} 更近哦！`;
    onFeedbackRef.current(msg, err > okThreshold);
    if (err <= okThreshold) {
      playSuccessChime();
      onStarEarned();
    } else {
      playGentleNudge();
    }
    void speakText(msg, "zh-CN");
    apiClient.recordMathLabPracticeSafe(childId, {
      skillId: "number_line_hop",
      correct: err <= okThreshold,
      detailNote: `estimate ${estTarget} guessed ${estGuess.toFixed(1)}`,
    });
  };

  return (
    <div className="flex w-full flex-col items-center gap-5 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-7">
      <div className="flex flex-col items-center gap-1.5 text-center">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF6E0] px-4 py-1 text-sm font-extrabold text-[#2B241E]">
            <Compass className="h-4 w-4 text-[#D96B43]" /> 把数字{" "}
            <span className="text-2xl text-[#D96B43]">{estTarget}</span> 放到绳子上！
          </span>
          <button
            type="button"
            aria-label="再听一遍题目"
            onClick={() =>
              void speakText(
                `小青蛙要跳到数字 ${estTarget}，点一点绳子猜猜 ${estTarget} 在哪里？`,
                "zh-CN",
              )
            }
            className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]"
          >
            <Volume2 className="h-4 w-4" />
          </button>
        </div>
        <p className="text-xs font-bold text-[#68594B]">
          点一点或拖一拖下面的魔法绳，猜猜 {estTarget} 大概在 0 和 {lineMax} 之间的哪里？
        </p>
      </div>

      <div className="w-full max-w-xl px-4 pb-6 pt-12">
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative flex h-12 cursor-pointer touch-none items-center"
        >
          <div className="h-3 w-full rounded-full border-2 border-[#2B241E] bg-[#FAF6EE]" />

          {showMidAnchor && !(estRevealed && estTarget === lineMax / 2) && (
            <div className="pointer-events-none absolute left-1/2 top-8 -translate-x-1/2 text-center">
              <div className="mx-auto h-3 w-0.5 bg-[#2B241E]/40" />
              <span className="text-xs font-bold text-[#68594B]">中点 {lineMax / 2}</span>
            </div>
          )}

          <span className="absolute -bottom-5 left-0 text-sm font-extrabold text-[#2B241E]">0</span>
          <span className="absolute -bottom-5 right-0 text-sm font-extrabold text-[#2B241E]">
            {lineMax}
          </span>

          {estGuess !== null && (
            <div
              className="pointer-events-none absolute -top-10 -translate-x-1/2 transition-all duration-100"
              style={{ left: `${(estGuess / lineMax) * 100}%` }}
            >
              <TokenIllustration iconKey="frog" size={44} />
            </div>
          )}

          {estRevealed && (
            <div
              className="pointer-events-none absolute top-1 -translate-x-1/2"
              style={{ left: `${(estTarget / lineMax) * 100}%` }}
            >
              <div className="flex flex-col items-center">
                <span className="h-8 w-1.5 rounded-full bg-[#388660]" />
                <span className="mt-1 whitespace-nowrap rounded-lg bg-[#388660] px-2 py-0.5 text-xs font-extrabold text-white">
                  真正 {estTarget}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => setShowMidAnchor((v) => !v)}
          className="rounded-full border border-[#2B241E]/25 bg-[#FAF6EE] px-3.5 py-1.5 text-xs font-bold text-[#68594B]"
        >
          {showMidAnchor ? "隐藏中点提示（高阶）" : `显示中点 ${lineMax / 2} 提示`}
        </button>
        {!estRevealed ? (
          <button
            type="button"
            disabled={estGuess === null}
            onClick={handleRevealEstimate}
            className="rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-2.5 text-base font-extrabold text-white disabled:opacity-40"
          >
            放好啦，揭晓刻度！
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              playTapPop();
              loadEstimate(lineMax);
            }}
            className="rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-2.5 text-base font-extrabold text-white"
          >
            再估一个神秘数字 →
          </button>
        )}
      </div>
    </div>
  );
}

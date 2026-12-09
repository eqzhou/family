import { Grid3X3, RotateCcw, Search, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import {
  playFanfare,
  playGentleNudge,
  playMarimbaStep,
  playSuccessChime,
  playTapPop,
} from "../../speech/soundEffects";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

type BoardMode = "skip" | "mystery";

function pickInteriorHundredCell(exclude?: number): number {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    // Rows 1..8 (11..90) and cols 2..9 (units digit 2..9) guarantee true same-row left/right & up/down neighbors
    const row = Math.floor(Math.random() * 8) + 1;
    const col = Math.floor(Math.random() * 8) + 2;
    const n = row * 10 + col;
    if (n !== exclude) return n;
  }
  return 45;
}

function buildMysteryChoices(target: number): number[] {
  const shownCross = new Set([target - 10, target - 1, target + 1, target + 10]);
  const swapped = (target % 10) * 10 + Math.floor(target / 10);
  const candidates = [target - 9, target + 9, target - 11, target + 11, target - 2, target + 2, swapped]
    .filter((v) => v >= 1 && v <= 100 && v !== target && !shownCross.has(v));
  const uniqueDistractors = Array.from(new Set(candidates))
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);
  return [target, ...uniqueDistractors].sort((a, b) => a - b);
}

export function HundredBoardLab({ childId, onStarEarned }: Props): ReactElement {
  const [mode, setMode] = useState<BoardMode>("skip");
  const [skipStep, setSkipStep] = useState<2 | 5 | 10>(10);
  const [litNumbers, setLitNumbers] = useState<number[]>([]);
  const [mysteryTarget, setMysteryTarget] = useState<number>(() => pickInteriorHundredCell());
  const [mysteryChoices, setMysteryChoices] = useState<number[]>(() => buildMysteryChoices(45));
  const [mysterySolved, setMysterySolved] = useState<boolean>(false);
  const [feedbackTone, setFeedbackTone] = useState<"ok" | "retry">("ok");
  const [feedback, setFeedback] = useState<string>(
    "点一点百数表上发光的数字，跟着节奏一起跳着数，看看会出现什么神奇条纹！",
  );

  const maxTarget = skipStep === 2 ? 20 : skipStep === 5 ? 50 : 100;
  const nextExpected = (litNumbers.length + 1) * skipStep;
  const skipDone = litNumbers.length > 0 && litNumbers[litNumbers.length - 1] >= maxTarget;

  const startMystery = useCallback((prevTarget?: number) => {
    const n = pickInteriorHundredCell(prevTarget);
    setMysteryTarget(n);
    setMysteryChoices(buildMysteryChoices(n));
    setMysterySolved(false);
    setFeedbackTone("ok");
    const msg = "百数表里藏起了一个神秘数字！看看它上下左右的邻居，猜猜问号里藏着几？";
    setFeedback(msg);
    void speakText(msg, "zh-CN");
  }, []);

  useEffect(() => {
    if (mode === "mystery") {
      startMystery();
    } else {
      setLitNumbers([]);
      setFeedbackTone("ok");
      const msg = `我们来 ${skipStep} 个 ${skipStep} 个跳着数！先点亮数字 ${skipStep} 吧！`;
      setFeedback(msg);
      void speakText(msg, "zh-CN");
    }
    return () => stopSpeaking();
  }, [mode, skipStep, startMystery]);

  const handleTapBoardCell = (num: number) => {
    if (mode !== "skip" || skipDone) return;
    if (num === nextExpected) {
      const updated = [...litNumbers, num];
      setLitNumbers(updated);
      setFeedbackTone("ok");
      playMarimbaStep(updated.length - 1);
      if (num >= maxTarget) {
        playFanfare();
        const msg = `太震撼啦！你完成了 ${skipStep} 个一跳直到 ${maxTarget}，快看百数表上亮起了整齐的竖条纹！`;
        setFeedback(msg);
        onStarEarned();
        void speakText(msg, "zh-CN");
        apiClient.recordMathLabPracticeSafe(childId, {
          skillId: "hundred_skip",
          correct: true,
          detailNote: `skip_${skipStep}_to_${maxTarget}`,
        });
      } else {
        setFeedback(`点亮 ${num}！下一个该跳到 ${num + skipStep} 啦！`);
        void speakText(String(num), "zh-CN");
      }
    } else {
      playGentleNudge();
      setFeedbackTone("retry");
      setFeedback(`这次是 ${skipStep} 个一跳哦！找找发光提示的数字 ${nextExpected} 在哪里？`);
    }
  };

  const handlePickMystery = (ans: number) => {
    if (mysterySolved) return;
    if (ans === mysteryTarget) {
      playSuccessChime();
      setMysterySolved(true);
      setFeedbackTone("ok");
      const msg = `猜对啦！左边加 1、上边加 10，藏起来的数字正好是 ${mysteryTarget}！`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "hundred_skip",
        correct: true,
        detailNote: `mystery_${mysteryTarget}`,
      });
    } else {
      playGentleNudge();
      setFeedbackTone("retry");
      const msg = `看左右邻居：左边的数加 1 就是它，或者看上面一格加 10！`;
      setFeedback(msg);
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "hundred_skip",
        correct: false,
        detailNote: `miss_${mysteryTarget}`,
      });
    }
  };

  // For mystery mode, show a clean zoomed 3x3 cross window of the 100-board so 6yo reads huge digits!
  const crossCells: Array<{ label: string; value: number | null; isTarget?: boolean }> = [
    { label: "上面 (-10)", value: mysteryTarget - 10 },
    { label: "左边 (-1)", value: mysteryTarget - 1 },
    { label: "神秘格", value: mysterySolved ? mysteryTarget : null, isTarget: true },
    { label: "右边 (+1)", value: mysteryTarget + 1 },
    { label: "下面 (+10)", value: mysteryTarget + 10 },
  ];

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setMode("skip");
          }}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            mode === "skip"
              ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
              : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
          }`}
        >
          <Grid3X3 className="h-4 w-4 text-[#388660]" /> 百数表跳数涂色
        </button>
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setMode("mystery");
          }}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            mode === "mystery"
              ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
              : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
          }`}
        >
          <Search className="h-4 w-4 text-[#2F72B0]" /> 十字邻居猜神秘数
        </button>
        {mode === "skip" &&
          ([10, 5, 2] as const).map((step) => (
            <button
              key={step}
              type="button"
              onClick={() => {
                playTapPop();
                setSkipStep(step);
              }}
              className={`rounded-full border border-[#2B241E]/35 px-3 py-1 text-xs font-extrabold ${
                skipStep === step ? "bg-[#388660] text-white" : "bg-[#FAF6EE] text-[#2B241E]"
              }`}
            >
              {step} 个一跳
            </button>
          ))}
        <button
          type="button"
          aria-label="朗读提示"
          onClick={() => void speakText(feedback, "zh-CN")}
          className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#FEF6E0]"
        >
          <Volume2 className="h-4 w-4" />
        </button>
      </div>

      {mode === "skip" ? (
        <div className="w-full rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-3 sm:p-5">
          <div className="grid grid-cols-10 gap-1 sm:gap-1.5">
            {Array.from({ length: 100 }, (_, i) => i + 1).map((num) => {
              const isLit = litNumbers.includes(num);
              const isNext = !skipDone && num === nextExpected;
              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => handleTapBoardCell(num)}
                  className={`flex h-8 min-w-0 items-center justify-center rounded-lg border px-0 text-[11px] font-extrabold transition sm:h-10 sm:text-sm ${
                    isLit
                      ? "border-[#2B241E] bg-[#388660] text-white scale-103"
                      : isNext
                        ? "animate-pulse border-2 border-[#D96B43] bg-[#F6D58E] text-[#2B241E]"
                        : "border-[#2B241E]/10 bg-[#FAF6EE] text-[#68594B] hover:bg-[#FFF9EB]"
                  }`}
                >
                  {num}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              onClick={() => {
                playTapPop();
                setLitNumbers([]);
                setFeedback(`重新开始 ${skipStep} 个一跳，先点 ${skipStep} 吧！`);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/25 bg-[#FAF6EE] px-4 py-1.5 text-xs font-bold"
            >
              <RotateCcw className="h-3.5 w-3.5" /> 清空重玩
            </button>
          </div>
        </div>
      ) : (
        <div className="flex w-full flex-col items-center gap-5 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-6">
          <div className="grid grid-cols-3 gap-2.5">
            <div />
            <div className="flex h-18 w-20 flex-col items-center justify-center rounded-2xl border-2 border-[#2B241E]/25 bg-[#EBF3FA]">
              <span className="text-[10px] font-bold text-[#2F72B0]">{crossCells[0].label}</span>
              <span className="text-2xl font-extrabold text-[#2B241E]">{crossCells[0].value}</span>
            </div>
            <div />
            <div className="flex h-18 w-20 flex-col items-center justify-center rounded-2xl border-2 border-[#2B241E]/25 bg-[#FAF6EE]">
              <span className="text-[10px] font-bold text-[#68594B]">{crossCells[1].label}</span>
              <span className="text-2xl font-extrabold text-[#2B241E]">{crossCells[1].value}</span>
            </div>
            <div
              className={`flex h-18 w-20 flex-col items-center justify-center rounded-2xl border-2 ${
                mysterySolved
                  ? "animate-pop border-[#388660] bg-[#EBF7F0] text-[#388660]"
                  : "border-dashed border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]"
              }`}
            >
              <span className="text-3xl font-extrabold">{crossCells[2].value ?? "?"}</span>
            </div>
            <div className="flex h-18 w-20 flex-col items-center justify-center rounded-2xl border-2 border-[#2B241E]/25 bg-[#FAF6EE]">
              <span className="text-[10px] font-bold text-[#68594B]">{crossCells[3].label}</span>
              <span className="text-2xl font-extrabold text-[#2B241E]">{crossCells[3].value}</span>
            </div>
            <div />
            <div className="flex h-18 w-20 flex-col items-center justify-center rounded-2xl border-2 border-[#2B241E]/25 bg-[#EBF3FA]">
              <span className="text-[10px] font-bold text-[#2F72B0]">{crossCells[4].label}</span>
              <span className="text-2xl font-extrabold text-[#2B241E]">{crossCells[4].value}</span>
            </div>
            <div />
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            {mysteryChoices.map((n) => (
              <button
                key={n}
                type="button"
                disabled={mysterySolved}
                onClick={() => handlePickMystery(n)}
                className={`h-14 w-18 rounded-2xl border-2 border-[#2B241E] text-2xl font-extrabold transition active:scale-95 ${
                  mysterySolved && n === mysteryTarget
                    ? "scale-105 bg-[#388660] text-white"
                    : "bg-[#FFFDF8] hover:bg-[#F6D58E]"
                }`}
              >
                {n}
              </button>
            ))}
          </div>

          {mysterySolved && (
            <button
              type="button"
              onClick={() => {
                playTapPop();
                startMystery(mysteryTarget);
              }}
              className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-2.5 text-base font-extrabold text-white"
            >
              再猜下一个神秘数 →
            </button>
          )}
        </div>
      )}

      <div
        className={`flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${
          feedbackTone === "ok"
            ? "bg-[#EBF7F0] text-[#225C3E]"
            : "bg-[#FFF5EE] text-[#D96B43]"
        }`}
      >
        <Sparkles
          className={`h-4 w-4 shrink-0 ${
            feedbackTone === "ok" ? "text-[#388660]" : "text-[#D96B43]"
          }`}
        />
        <span>{feedback}</span>
      </div>
    </div>
  );
}

import { Grid3X3, Lightbulb, Palette, RotateCcw, Search, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playFanfare, playGentleNudge, playMarimbaStep, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import { buildMysteryChoices, type MysteryLevel, pickInteriorHundredCell } from "./hundredBoardUtils";
import { HundredMysteryPanel } from "./HundredMysteryPanel";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

type BoardMode = "skip" | "column_plus10" | "parity" | "mystery";

export function HundredBoardLab({ childId, onStarEarned }: Props): ReactElement {
  const [mode, setMode] = useState<BoardMode>("skip");
  const [skipStep, setSkipStep] = useState<2 | 5 | 10>(10);
  const [colStart, setColStart] = useState<number>(3);
  const [lightsOff, setLightsOff] = useState<boolean>(true);
  const [stepWrongCount, setStepWrongCount] = useState<number>(0);
  const [totalSkipWrongs, setTotalSkipWrongs] = useState<number>(0);
  const [mysteryLevel, setMysteryLevel] = useState<MysteryLevel>(1);
  const [mysteryWrongCount, setMysteryWrongCount] = useState<number>(0);
  const [litNumbers, setLitNumbers] = useState<number[]>([]);
  const [mysteryTarget, setMysteryTarget] = useState<number>(() => pickInteriorHundredCell());
  const [mysteryChoices, setMysteryChoices] = useState<number[]>(() => buildMysteryChoices(45));
  const [mysterySolved, setMysterySolved] = useState<boolean>(false);
  const [feedbackTone, setFeedbackTone] = useState<"ok" | "retry">("ok");
  const [feedback, setFeedback] = useState<string>("关灯挑战！自己数下一个跳数，点错 2 次会轻轻亮灯提示哦！");

  // Extended targets: skip-2 up to 40, skip-5 up to 100, skip-10 up to 100
  const maxTarget = mode === "column_plus10" ? 90 + colStart : skipStep === 2 ? 40 : 100;
  const nextExpected =
    mode === "column_plus10"
      ? colStart + litNumbers.length * 10
      : (litNumbers.length + 1) * skipStep;
  const skipDone = litNumbers.length > 0 && litNumbers[litNumbers.length - 1] >= maxTarget;

  const startMystery = useCallback((prevTarget?: number) => {
    const n = pickInteriorHundredCell(prevTarget);
    setMysteryTarget(n);
    setMysteryChoices(buildMysteryChoices(n));
    setMysteryWrongCount(0);
    setMysterySolved(false);
    setFeedbackTone("ok");
    setFeedback("猜猜百数表里的神秘数字！看邻居找 +1/-1 和 +10/-10 规律！");
  }, []);

  useEffect(() => {
    if (mode === "mystery") {
      startMystery();
    } else if (mode === "column_plus10") {
      const start = Math.floor(Math.random() * 9) + 1;
      setColStart(start);
      setLitNumbers([]);
      setStepWrongCount(0);
      setTotalSkipWrongs(0);
      setFeedbackTone("ok");
      setFeedback(`从任意数 ${start} 出发，每次 +10 竖着往下跳！先点 ${start}！`);
    } else if (mode === "parity") {
      setFeedbackTone("ok");
      setFeedback("单双数彩虹染色！暖色是单数，蓝色是双数，看看竖列藏着什么秘密！");
    } else {
      setLitNumbers([]);
      setStepWrongCount(0);
      setTotalSkipWrongs(0);
      setFeedbackTone("ok");
      setFeedback(`${skipStep} 个一跳直到 ${skipStep === 2 ? 40 : 100}！先点数字 ${skipStep} 吧！`);
    }
    return () => stopSpeaking();
  }, [mode, skipStep, startMystery]);

  const handleTapBoardCell = (num: number) => {
    if (mode === "parity") {
      playMarimbaStep(num % 10);
      const isEven = num % 2 === 0;
      setFeedback(`${num} 是【${isEven ? "双数（蓝色）" : "单数（暖橙）"}】！它能两个两个正好分完${isEven ? "！" : "吗？会多出 1 个哦！"}`);
      return;
    }
    if ((mode !== "skip" && mode !== "column_plus10") || skipDone) return;
    if (num === nextExpected) {
      const updated = [...litNumbers, num];
      setLitNumbers(updated);
      setStepWrongCount(0);
      setFeedbackTone("ok");
      playMarimbaStep(updated.length - 1);
      if (num >= maxTarget) {
        playFanfare();
        const msg =
          mode === "column_plus10"
            ? `太酷啦！从 ${colStart} 起一路 +10 到 ${maxTarget}，个位全都一样！`
            : `完成 ${skipStep} 个一跳直到 ${maxTarget}！整齐条纹亮起来啦！`;
        setFeedback(msg);
        onStarEarned();
        void speakText(msg, "zh-CN");
        apiClient.recordMathLabPracticeSafe(childId, {
          skillId: "hundred_skip",
          correct: true,
          attemptNumber: totalSkipWrongs + 1,
          detailNote: mode === "column_plus10" ? `col_plus10_${colStart}` : `skip_${skipStep}_to_${maxTarget}`,
        });
      } else {
        setFeedback(`点亮 ${num}！下一格再跳 ${mode === "column_plus10" ? 10 : skipStep}！`);
        void speakText(String(num), "zh-CN");
      }
    } else {
      playGentleNudge();
      const ns = stepWrongCount + 1;
      const nt = totalSkipWrongs + 1;
      setStepWrongCount(ns);
      setTotalSkipWrongs(nt);
      setFeedbackTone("retry");
      setFeedback(ns >= 2 || !lightsOff ? `小提示亮灯啦！下一个是 ${nextExpected}！` : `再数一数下一格是几哦！`);
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "hundred_skip", correct: false, attemptNumber: nt, detailNote: `miss_skip_${nextExpected}` });
    }
  };

  const handlePickMystery = (ans: number) => {
    if (mysterySolved) return;
    const attemptNumber = mysteryWrongCount + 1;
    if (ans === mysteryTarget) {
      playSuccessChime();
      setMysterySolved(true);
      setFeedbackTone("ok");
      const msg = `猜对啦！神秘格子里正好藏着 ${mysteryTarget}！`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "hundred_skip", correct: true, attemptNumber, detailNote: `mystery_L${mysteryLevel}_${mysteryTarget}` });
    } else {
      playGentleNudge();
      setMysteryWrongCount(attemptNumber);
      setFeedbackTone("retry");
      setFeedback("提示：上下差 10（十位变 1），左右差 1（个位变 1）！");
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "hundred_skip", correct: false, attemptNumber, detailNote: `miss_${mysteryTarget}` });
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {([
          ["skip", "跳数涂色", Grid3X3],
          ["column_plus10", "任意数+10竖跳", Grid3X3],
          ["parity", "单双数彩虹", Palette],
          ["mystery", "邻居猜神秘数", Search],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => { playTapPop(); setMode(key); }}
            className={`tactile-btn inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-extrabold ${
              mode === key ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]" : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
        {mode === "skip" && ([10, 5, 2] as const).map((step) => (
          <button key={step} type="button" onClick={() => setSkipStep(step)} className={`rounded-full border px-2.5 py-1 text-xs font-extrabold ${skipStep === step ? "bg-[#388660] text-white" : "bg-[#FAF6EE]"}`}>
            {step}个一跳
          </button>
        ))}
        {(mode === "skip" || mode === "column_plus10") && (
          <button type="button" aria-pressed={lightsOff} onClick={() => setLightsOff((v) => !v)} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-extrabold ${lightsOff ? "border-[#2B241E] bg-[#2B241E] text-[#F6D58E]" : "border-[#D89216]/50 bg-[#FEF6E0] text-[#7D520A]"}`}>
            <Lightbulb className="h-3.5 w-3.5" /> {lightsOff ? "关灯" : "亮灯"}
          </button>
        )}
        <button type="button" aria-label="朗读提示" onClick={() => void speakText(feedback, "zh-CN")} className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2B241E]/30 bg-[#FEF6E0]">
          <Volume2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {mode === "mystery" ? (
        <HundredMysteryPanel
          level={mysteryLevel}
          mysteryTarget={mysteryTarget}
          mysteryChoices={mysteryChoices}
          mysterySolved={mysterySolved}
          onLevelChange={(lvl) => { setMysteryLevel(lvl); startMystery(mysteryTarget); }}
          onPick={handlePickMystery}
          onNext={() => startMystery(mysteryTarget)}
        />
      ) : (
        <div className="w-full rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-3 sm:p-5">
          <div className="grid grid-cols-10 gap-1 sm:gap-1.5">
            {Array.from({ length: 100 }, (_, i) => i + 1).map((num) => {
              const isLit = litNumbers.includes(num);
              const isNext = mode !== "parity" && !skipDone && num === nextExpected && (!lightsOff || stepWrongCount >= 2);
              const parityCls = num % 2 === 0 ? "border-[#2F72B0]/40 bg-[#DCEAF7] text-[#204E7A]" : "border-[#D96B43]/40 bg-[#FEF0E4] text-[#9C441F]";
              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => handleTapBoardCell(num)}
                  className={`flex h-8 min-w-0 items-center justify-center rounded-lg border px-0 text-[11px] font-extrabold transition sm:h-10 sm:text-sm ${
                    mode === "parity"
                      ? parityCls
                      : isLit
                        ? "border-[#2B241E] bg-[#388660] text-white"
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
          {mode !== "parity" && (
            <div className="mt-3 flex justify-center">
              <button type="button" onClick={() => { setLitNumbers([]); setStepWrongCount(0); setTotalSkipWrongs(0); }} className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/25 bg-[#FAF6EE] px-4 py-1.5 text-xs font-bold">
                <RotateCcw className="h-3.5 w-3.5" /> 清空重玩
              </button>
            </div>
          )}
        </div>
      )}

      <div className={`flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${feedbackTone === "ok" ? "bg-[#EBF7F0] text-[#225C3E]" : "bg-[#FFF5EE] text-[#D96B43]"}`}>
        <Sparkles className={`h-4 w-4 shrink-0 ${feedbackTone === "ok" ? "text-[#388660]" : "text-[#D96B43]"}`} />
        <span>{feedback}</span>
      </div>
    </div>
  );
}

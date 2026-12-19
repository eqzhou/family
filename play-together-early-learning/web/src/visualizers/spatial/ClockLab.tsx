import { CheckCircle2, Clock, Eye, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playGentleNudge, playMarimbaStep, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import { ClockFaceSvg } from "./ClockFaceSvg";
import { buildClockReadChoices, formatDigital, formatTimeZh, randomTimeChallenge, type TimeSpec } from "./clockData";
import type { ClockLevel, ClockMinute } from "./clockDialUtils";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

const MINUTE_CYCLE_BY_LEVEL: Record<ClockLevel, readonly ClockMinute[]> = {
  1: [0],
  2: [0, 30],
  3: [0, 15, 30, 45],
};

export function ClockLab({ childId, onStarEarned }: Props): ReactElement {
  const [mode, setMode] = useState<"set" | "read">("set");
  const [level, setLevel] = useState<ClockLevel>(2);
  const [target, setTarget] = useState<TimeSpec>(() => randomTimeChallenge(undefined, 2));
  const [dialHour, setDialHour] = useState<number>(12);
  const [dialMinute, setDialMinute] = useState<ClockMinute>(0);
  const [showDigitalHint, setShowDigitalHint] = useState(false);
  const [wrongCount, setWrongCount] = useState(0);
  const [solved, setSolved] = useState(false);
  const [feedback, setFeedback] = useState("");

  const startNext = useCallback((nextMode: "set" | "read", nextLevel: ClockLevel, prevStory?: string) => {
    const t = randomTimeChallenge(prevStory, nextLevel);
    setTarget(t);
    setDialHour(t.startHour ?? (t.hour === 12 ? 6 : 12));
    setDialMinute(t.startMinute ?? 0);
    setShowDigitalHint(false);
    setWrongCount(0);
    setSolved(false);
    setFeedback("");
    const prompt =
      nextMode === "set"
        ? t.elapsedMinutes
          ? t.storyZh
          : `${t.storyZh}！请把小闹钟拨到 ${formatTimeZh(t.hour, t.minute)}！`
        : "看看红短针和蓝长针，现在是几点啦？";
    void speakText(prompt, "zh-CN");
  }, []);

  useEffect(() => {
    startNext(mode, level);
    return () => stopSpeaking();
  }, [mode, level, startNext]);

  const handleCheckSet = () => {
    if (solved) return;
    const attemptNumber = wrongCount + 1;
    if (dialHour === target.hour && dialMinute === target.minute) {
      playSuccessChime();
      setSolved(true);
      const msg = `拨得太准啦！正好是 ${formatTimeZh(target.hour, target.minute)}（${formatDigital(target.hour, target.minute)}）！`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "clock_time", correct: true, attemptNumber, detailNote: `L${level}_set_${formatDigital(target.hour, target.minute)}` });
    } else {
      playGentleNudge();
      setWrongCount(attemptNumber);
      const hint = dialMinute !== target.minute
        ? "蓝长分针还没对准哦！可以拖分针（12整点 / 3一刻 / 6半点 / 9四十五）！"
        : `红短时针还没对准哦！目标在 ${target.hour} 点附近！`;
      setFeedback(hint);
      void speakText(hint, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "clock_time", correct: false, attemptNumber, detailNote: `miss_set_${formatDigital(target.hour, target.minute)}` });
    }
  };

  const handlePickRead = (choice: { hour: number; minute: ClockMinute }) => {
    if (solved) return;
    const attemptNumber = wrongCount + 1;
    if (choice.hour === target.hour && choice.minute === target.minute) {
      playSuccessChime();
      setSolved(true);
      const msg = `认表小能手！现在正好是 ${formatTimeZh(target.hour, target.minute)}！`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "clock_time", correct: true, attemptNumber, detailNote: `L${level}_read_${formatDigital(target.hour, target.minute)}` });
    } else {
      playGentleNudge();
      setWrongCount(attemptNumber);
      const hint = "记住：短红针看几点，长蓝针指 12 整点、3 一刻、6 半点、9 四十五分！";
      setFeedback(hint);
      void speakText(hint, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "clock_time", correct: false, attemptNumber, detailNote: `miss_read_${formatDigital(target.hour, target.minute)}` });
    }
  };

  const minuteOptions = MINUTE_CYCLE_BY_LEVEL[level];
  const displayHour = mode === "set" ? dialHour : target.hour;
  const displayMin = mode === "set" ? dialMinute : target.minute;

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" onClick={() => { playTapPop(); setMode("set"); }} className={`tactile-btn inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-xs font-extrabold ${mode === "set" ? "border-[#2B241E] bg-[#F6D58E]" : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"}`}>
          <Clock className="h-3.5 w-3.5 text-[#D96B43]" /> 拖拽拨表
        </button>
        <button type="button" onClick={() => { playTapPop(); setMode("read"); }} className={`tactile-btn inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-xs font-extrabold ${mode === "read" ? "border-[#2B241E] bg-[#F6D58E]" : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"}`}>
          <Eye className="h-3.5 w-3.5 text-[#2F72B0]" /> 看表猜几点
        </button>
        {([
          [1, "L1 整点"],
          [2, "L2 半点"],
          [3, "L3 一刻钟/经过时间"],
        ] as const).map(([lvl, label]) => (
          <button key={lvl} type="button" onClick={() => { playTapPop(); setLevel(lvl); }} className={`rounded-full border px-3 py-1 text-xs font-extrabold ${level === lvl ? "border-[#2B241E] bg-[#DCEAF7] text-[#204E7A]" : "border-[#2B241E]/25 bg-[#FAF6EE] text-[#68594B]"}`}>
            {label}
          </button>
        ))}
      </div>

      <div className={`flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] p-5 transition ${target.isNight ? "bg-[#EEF2FA]" : "bg-[#FFFDF8]"}`}>
        <div className="flex items-center justify-center gap-2 text-center">
          <span className="text-lg">{target.isNight ? "🌙" : "☀️"}</span>
          <p className="text-base font-extrabold text-[#2B241E] sm:text-lg">
            {mode === "set"
              ? target.elapsedMinutes
                ? target.storyZh
                : `${target.storyZh}：拨到【${formatTimeZh(target.hour, target.minute)}】`
              : "看看表盘，现在是几点啦？"}
          </p>
          <button type="button" aria-label="再听一遍" onClick={() => void speakText(mode === "set" ? target.storyZh : "现在表盘上是几点啦？", "zh-CN")} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]">
            <Volume2 className="h-4 w-4" />
          </button>
        </div>

        <ClockFaceSvg
          hour={displayHour}
          minute={displayMin}
          isNight={target.isNight}
          dragLevel={level}
          highlightHour={mode === "set" || solved}
          onPickHour={mode === "set" && !solved ? (h) => { playMarimbaStep(h); setDialHour(h); } : undefined}
          onDragTime={mode === "set" && !solved ? (h, m) => { setDialHour(h); setDialMinute(m); } : undefined}
        />

        <p className="text-[11px] font-bold text-[#68594B]">
          {mode === "set" ? "直接拖蓝长分针或红短时针旋转，也可以点数字或按钮调节！" : "红短针看小时，蓝长针看分钟"}
        </p>

        {mode === "set" ? (
          <>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button type="button" disabled={solved} onClick={() => { const n = dialHour === 1 ? 12 : dialHour - 1; playMarimbaStep(n); setDialHour(n); }} className="rounded-xl border-2 border-[#2B241E] bg-[#FAF6EE] px-3.5 py-1.5 text-xs font-extrabold">时针 -1</button>
              <button type="button" onClick={() => setShowDigitalHint((v) => !v)} className="inline-flex items-center gap-1 rounded-xl border border-[#2B241E]/25 bg-[#FAF6EE] px-3 py-1.5 text-xs font-extrabold text-[#68594B]">
                <Eye className="h-3.5 w-3.5" /> {solved ? formatDigital(dialHour, dialMinute) : showDigitalHint ? `收起 (${formatDigital(dialHour, dialMinute)})` : "偷看电子表"}
              </button>
              <button type="button" disabled={solved} onClick={() => { const n = dialHour === 12 ? 1 : dialHour + 1; playMarimbaStep(n); setDialHour(n); }} className="rounded-xl border-2 border-[#2B241E] bg-[#F6D58E] px-3.5 py-1.5 text-xs font-extrabold">时针 +1</button>
              {minuteOptions.length > 1 && minuteOptions.map((m) => (
                <button key={m} type="button" disabled={solved} onClick={() => { playTapPop(); setDialMinute(m); }} className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold ${dialMinute === m ? "border-[#2B241E] bg-[#DCEAF7] text-[#204E7A]" : "border-[#2B241E]/25 bg-white"}`}>
                  :{String(m).padStart(2, "0")}
                </button>
              ))}
            </div>
            {!solved ? (
              <button type="button" onClick={handleCheckSet} className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-2.5 text-base font-extrabold text-white">
                <CheckCircle2 className="h-5 w-5" /> 拨好了，检查时间！
              </button>
            ) : (
              <button type="button" onClick={() => { playTapPop(); startNext("set", level, target.storyZh); }} className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-2.5 text-base font-extrabold text-white">
                下一个时间故事 →
              </button>
            )}
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-3">
            {buildClockReadChoices(target).map((ch) => (
              <button key={`${ch.hour}-${ch.minute}`} type="button" disabled={solved} onClick={() => handlePickRead(ch)} className={`rounded-2xl border-2 border-[#2B241E] px-4 py-2.5 text-base font-extrabold ${solved && ch.hour === target.hour && ch.minute === target.minute ? "scale-105 bg-[#388660] text-white" : "bg-[#FFFDF8] hover:bg-[#F6D58E]"}`}>
                {formatTimeZh(ch.hour, ch.minute)}（{formatDigital(ch.hour, ch.minute)}）
              </button>
            ))}
            {solved && (
              <button type="button" onClick={() => { playTapPop(); startNext("read", level, target.storyZh); }} className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-6 py-2.5 text-base font-extrabold text-white">
                再猜一题 →
              </button>
            )}
          </div>
        )}
      </div>

      {feedback && (
        <div className={`animate-pop flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${solved ? "bg-[#EBF7F0] text-[#388660]" : "bg-[#FFF5EE] text-[#D96B43]"}`}>
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
}

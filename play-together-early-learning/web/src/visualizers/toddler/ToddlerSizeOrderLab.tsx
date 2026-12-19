import { Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playFanfare, playGentleNudge, playMarimbaStep, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import type { ToddlerTier } from "../../views/ToddlerPlaygroundView";
import { TokenIllustration } from "../SvgIcons";
import {
  buildOrderRound,
  getMeasurePrompt,
  MEASURE_DIMS,
  type MeasureDim,
  type MeasureToken,
  type OrderRound,
  WEIGHT_PAIRS,
} from "./toddlerSizeUtils";

interface Props {
  childId: string;
  tier: ToddlerTier;
  onStarEarned: () => void;
}

export function ToddlerSizeOrderLab({ childId, tier, onStarEarned }: Props): ReactElement {
  const twoItemMode = tier === "2yo";
  const [dim, setDim] = useState<MeasureDim>("size");
  const [round, setRound] = useState<OrderRound>(() => buildOrderRound("size", twoItemMode));
  const [placed, setPlaced] = useState<MeasureToken[]>([]);
  const [weightIdx, setWeightIdx] = useState(0);
  const [weightFlipped, setWeightFlipped] = useState(false);
  const [askHeavy, setAskHeavy] = useState(true);
  const [wrongCount, setWrongCount] = useState(0);
  const [solved, setSolved] = useState(false);
  const [wins, setWins] = useState(0);
  const [feedback, setFeedback] = useState("");

  const startNext = useCallback((nextDim: MeasureDim, twoMode: boolean) => {
    setWrongCount(0);
    setSolved(false);
    setFeedback("");
    if (nextDim === "weight") {
      const idx = Math.floor(Math.random() * WEIGHT_PAIRS.length);
      const flip = Math.random() < 0.5;
      const askH = Math.random() < 0.5;
      setWeightIdx(idx);
      setWeightFlipped(flip);
      setAskHeavy(askH);
      void speakText(`看跷跷板！哪一边【更${askH ? "重" : "轻"}】呢？`, "zh-CN");
      return;
    }
    const r = buildOrderRound(nextDim, twoMode);
    setRound(r);
    setPlaced([]);
    void speakText(getMeasurePrompt(r), "zh-CN");
  }, []);

  useEffect(() => {
    startNext(dim, twoItemMode);
    return () => stopSpeaking();
  }, [dim, twoItemMode, startNext]);

  const handleTapToken = (tok: MeasureToken) => {
    if (solved || placed.some((p) => p.rank === tok.rank)) return;
    const expectedRank = round.expectedRanks[placed.length];
    if (tok.rank === expectedRank) {
      const updated = [...placed, tok];
      setPlaced(updated);
      playMarimbaStep(updated.length * 2 - 1);
      if (updated.length >= round.tokens.length) {
        playFanfare();
        setSolved(true);
        const nw = wins + 1;
        setWins(nw);
        const cheer = nw % 4 === 0 ? " 🎉 连续 4 轮测量小冠军！" : "";
        const msg = `排得太整齐啦！${cheer}`;
        setFeedback(msg);
        onStarEarned();
        void speakText(msg, "zh-CN");
        apiClient.recordMathLabPracticeSafe(childId, { skillId: "toddler_size", correct: true, attemptNumber: wrongCount + 1, detailNote: `${dim}_${twoItemMode ? "2" : "3"}` });
      } else {
        setFeedback("选对啦！接着找下一个！");
      }
    } else {
      playGentleNudge();
      const nw = wrongCount + 1;
      setWrongCount(nw);
      setFeedback("再对齐起点仔仔细细比一比哦！");
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "toddler_size", correct: false, attemptNumber: nw, detailNote: `miss_${dim}` });
    }
  };

  const wPair = WEIGHT_PAIRS[weightIdx] ?? WEIGHT_PAIRS[0];
  const leftIsHeavy = !weightFlipped;
  const promptText = dim === "weight"
    ? `跷跷板比轻重：沉下去的那一边更重哦！点一点【更${askHeavy ? "重" : "轻"}】的宝贝！`
    : getMeasurePrompt(round);

  const handlePickWeight = (side: "left" | "right") => {
    if (solved) return;
    const pickedHeavy = side === "left" ? leftIsHeavy : !leftIsHeavy;
    const attemptNumber = wrongCount + 1;
    if (pickedHeavy === askHeavy) {
      playSuccessChime();
      setSolved(true);
      setWins((w) => w + 1);
      const msg = `猜对啦！${askHeavy ? `${wPair.heavyName}把跷跷板压下去，更重！` : `${wPair.lightName}翘到高高处，更轻！`}`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "toddler_size", correct: true, attemptNumber, detailNote: "weight" });
    } else {
      playGentleNudge();
      setWrongCount(attemptNumber);
      setFeedback("记住：越重会把跷跷板压得越低，越轻会翘得越高哦！");
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "toddler_size", correct: false, attemptNumber, detailNote: "miss_weight" });
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {MEASURE_DIMS.map((d) => (
          <button
            key={d.key}
            type="button"
            onClick={() => { playTapPop(); setDim(d.key); }}
            className={`rounded-full border-2 border-[#2B241E] px-4 py-1 text-xs font-extrabold sm:text-sm ${
              dim === d.key ? "bg-[#F6D58E]" : "bg-[#FFFDF8]"
            }`}
          >
            {d.label}
          </button>
        ))}
        {wins > 0 && (
          <span className="rounded-full bg-[#DDF2E5] px-2.5 py-1 text-xs font-extrabold text-[#225C3E]">
            已通关 {wins} 轮
          </span>
        )}
      </div>

      <div className="flex items-center justify-center gap-2 text-center">
        <p className="text-base font-extrabold text-[#2B241E]">{promptText}</p>
        <button type="button" aria-label="再听一遍" onClick={() => void speakText(promptText, "zh-CN")} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]">
          <Volume2 className="h-4 w-4" />
        </button>
      </div>

      {dim === "weight" ? (
        <div className="flex w-full max-w-lg flex-col items-center gap-5 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-6">
          <div className="relative flex h-44 w-full items-center justify-center">
            <div className={`flex w-full max-w-sm items-end justify-between border-b-8 border-[#2B241E] px-4 pb-2 transition-transform duration-300 ${leftIsHeavy ? "-rotate-10" : "rotate-10"}`}>
              <button type="button" disabled={solved} onClick={() => handlePickWeight("left")} className="flex flex-col items-center gap-1 rounded-2xl bg-[#FAF6EE] p-3 hover:bg-[#FEF6E0]">
                <TokenIllustration iconKey={leftIsHeavy ? wPair.heavyIcon : wPair.lightIcon} size={62} />
                <span className="text-xs font-extrabold text-[#2B241E]">{leftIsHeavy ? wPair.heavyName : wPair.lightName}</span>
              </button>
              <button type="button" disabled={solved} onClick={() => handlePickWeight("right")} className="flex flex-col items-center gap-1 rounded-2xl bg-[#FAF6EE] p-3 hover:bg-[#FEF6E0]">
                <TokenIllustration iconKey={leftIsHeavy ? wPair.lightIcon : wPair.heavyIcon} size={62} />
                <span className="text-xs font-extrabold text-[#2B241E]">{leftIsHeavy ? wPair.lightName : wPair.heavyName}</span>
              </button>
            </div>
            <div className="pointer-events-none absolute bottom-5 h-0 w-0 border-x-[22px] border-b-[32px] border-x-transparent border-b-[#D96B43]" />
          </div>
          {solved && (
            <button type="button" onClick={() => { playTapPop(); startNext("weight", twoItemMode); }} className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-2.5 text-base font-extrabold text-white">
              再玩一次跷跷板 →
            </button>
          )}
        </div>
      ) : (
        <div className="flex w-full max-w-xl flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 sm:p-5">
          <span className="rounded-full bg-[#FEF6E0] px-3.5 py-1 text-xs font-extrabold text-[#2B241E]">
            已完成排队：{placed.length} / {round.tokens.length}
          </span>

          {dim === "length" ? (
            <div className="flex w-full flex-col gap-3 border-l-4 border-[#D96B43] pl-3">
              {round.tokens.map((tok) => {
                const orderIdx = placed.findIndex((p) => p.rank === tok.rank);
                return (
                  <button
                    key={tok.rank}
                    type="button"
                    disabled={orderIdx >= 0}
                    onClick={() => handleTapToken(tok)}
                    className={`flex h-11 items-center rounded-r-2xl border-2 transition ${orderIdx >= 0 ? "border-[#388660] bg-[#EBF7F0] opacity-70" : "border-[#2B241E] hover:opacity-90"}`}
                    style={{ width: `${tok.barPct}%`, backgroundColor: orderIdx >= 0 ? undefined : tok.color }}
                  >
                    <span className="ml-2 rounded-full bg-white/90 px-2 py-0.5 text-xs font-extrabold text-[#2B241E]">
                      {orderIdx >= 0 ? `第 ${orderIdx + 1}` : "✏️"}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : dim === "height" ? (
            <div className={`grid w-full items-end gap-3 border-b-4 border-[#D96B43] pb-2 ${round.tokens.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
              {round.tokens.map((tok) => {
                const orderIdx = placed.findIndex((p) => p.rank === tok.rank);
                return (
                  <button
                    key={tok.rank}
                    type="button"
                    disabled={orderIdx >= 0}
                    onClick={() => handleTapToken(tok)}
                    className={`mx-auto flex w-20 items-start justify-center rounded-t-2xl border-2 pt-2 transition ${orderIdx >= 0 ? "border-[#388660] bg-[#EBF7F0] opacity-75" : "border-[#2B241E]"}`}
                    style={{ height: `${tok.barPct * 1.45}px`, backgroundColor: orderIdx >= 0 ? undefined : tok.color }}
                  >
                    <span className="rounded-full bg-white px-2 py-0.5 text-xs font-extrabold text-[#2B241E]">
                      {orderIdx >= 0 ? `第 ${orderIdx + 1}` : "塔"}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className={`grid w-full items-end gap-3 ${round.tokens.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
              {round.tokens.map((tok) => {
                const orderIdx = placed.findIndex((p) => p.rank === tok.rank);
                return (
                  <button
                    key={tok.rank}
                    type="button"
                    disabled={orderIdx >= 0}
                    onClick={() => handleTapToken(tok)}
                    className={`flex min-h-[120px] flex-col items-center justify-end gap-2 rounded-3xl border-2 p-3 transition ${orderIdx >= 0 ? "border-[#388660] bg-[#EBF7F0] opacity-75" : "border-[#2B241E] bg-[#FAF6EE] hover:-translate-y-1"}`}
                  >
                    <TokenIllustration iconKey={round.iconKey} size={tok.px} />
                    {orderIdx >= 0 && <span className="rounded-full bg-[#388660] px-2 py-0.5 text-[11px] font-extrabold text-white">第 {orderIdx + 1}</span>}
                  </button>
                );
              })}
            </div>
          )}

          {solved && (
            <button type="button" onClick={() => { playTapPop(); startNext(dim, twoItemMode); }} className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-2.5 text-base font-extrabold text-white">
              再给下一组排排队 →
            </button>
          )}
        </div>
      )}

      {feedback && (
        <div className={`animate-pop flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${solved ? "bg-[#EBF7F0] text-[#388660]" : "bg-[#FFF5EE] text-[#D96B43]"}`}>
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
}

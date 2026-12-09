import { ArrowLeftRight, CheckCircle2, Sparkles, Trophy, Volume2 } from "lucide-react";
import { type ReactElement, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText } from "../../speech/speechBridge";
import {
  playFanfare,
  playGentleNudge,
  playMarimbaStep,
  playSuccessChime,
  playTapPop,
} from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

const TARGET_WHOLES = [4, 5, 6, 7, 8, 9, 10] as const;
const PLATE_ICONS = [
  { key: "strawberry", label: "草莓" },
  { key: "apple", label: "苹果" },
  { key: "duck", label: "小鸭" },
  { key: "rabbit", label: "小兔" },
] as const;

export function PlateSplitLab({ childId, onStarEarned }: Props): ReactElement {
  const [whole, setWhole] = useState<number>(6);
  const [iconKey, setIconKey] = useState<string>("strawberry");
  const [leftCount, setLeftCount] = useState<number>(1);
  const [foundSplits, setFoundSplits] = useState<Array<[number, number]>>([]);
  const [feedback, setFeedback] = useState<string>(
    "点一点果子把它们在左右盘子之间搬家，看看能找出多少种不同的分法！",
  );

  const rightCount = whole - leftCount;
  const totalPossible = whole - 1;
  const allFound = foundSplits.length >= totalPossible;

  const handleSelectWhole = (nextWhole: number) => {
    setWhole(nextWhole);
    setLeftCount(1);
    setFoundSplits([]);
    const msg = `我们来找一找 ${nextWhole} 一共有几种不同的分盘方法吧！`;
    setFeedback(msg);
    void speakText(msg, "zh-CN");
  };

  const moveItem = (deltaLeft: 1 | -1) => {
    const next = Math.max(0, Math.min(whole, leftCount + deltaLeft));
    if (next === leftCount) return;
    setLeftCount(next);
    playMarimbaStep(next);
  };

  const handleCollectSplit = () => {
    if (leftCount === 0 || rightCount === 0) {
      playGentleNudge();
      const msg = "两个盘子里都至少放 1 个好朋友，再来收进藏宝盒哦！";
      setFeedback(msg);
      void speakText(msg, "zh-CN");
      return;
    }

    const already = foundSplits.some(([a, b]) => a === leftCount && b === rightCount);
    if (already) {
      playGentleNudge();
      const msg = `${leftCount} 和 ${rightCount} 已经收藏过啦！再搬走 1 个试试新分法吧！`;
      setFeedback(msg);
      void speakText(msg, "zh-CN");
      return;
    }

    const nextPair: [number, number] = [leftCount, rightCount];
    const updated: Array<[number, number]> = [...foundSplits, nextPair].sort(
      (x, y) => x[0] - y[0],
    );
    setFoundSplits(updated);
    onStarEarned();

    const finishedNow = updated.length >= totalPossible;
    if (finishedNow) {
      playFanfare();
    } else {
      playSuccessChime();
    }
    const msg = finishedNow
      ? `哇塞！你集齐了 ${whole} 的全部 ${totalPossible} 种分法！发现规律了吗：左盘多 1 个，右盘就少 1 个！`
      : `太棒啦！找到新分法：${leftCount} 和 ${rightCount} 合起来是 ${whole}！还差 ${totalPossible - updated.length} 种！`;
    setFeedback(msg);
    void speakText(msg, "zh-CN");

    apiClient.recordMathLabPracticeSafe(childId, {
      skillId: "plate_split",
      correct: true,
      detailNote: `${whole}=${leftCount}+${rightCount} (${updated.length}/${totalPossible})`,
    });
  };

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="text-xs font-extrabold text-[#68594B]">选总数：</span>
        {TARGET_WHOLES.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => handleSelectWhole(n)}
            className={`h-9 w-9 rounded-full border-2 border-[#2B241E] text-sm font-extrabold transition ${
              whole === n ? "scale-110 bg-[#F6D58E]" : "bg-[#FFFDF8] hover:bg-[#FFF9EB]"
            }`}
          >
            {n}
          </button>
        ))}
        <span className="ml-2 text-xs font-extrabold text-[#68594B]">换图案：</span>
        {PLATE_ICONS.map((ic) => (
          <button
            key={ic.key}
            type="button"
            onClick={() => setIconKey(ic.key)}
            className={`inline-flex items-center gap-1 rounded-full border border-[#2B241E]/30 px-2.5 py-1 text-xs font-bold ${
              iconKey === ic.key ? "bg-[#EBF7F0] border-[#388660]" : "bg-[#FFFDF8]"
            }`}
          >
            <TokenIllustration iconKey={ic.key} size={20} />
            {ic.label}
          </button>
        ))}
      </div>

      <div className="w-full rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-center gap-3 text-center">
          <span className="rounded-2xl bg-[#F3EAD8] px-5 py-1.5 text-2xl font-extrabold text-[#2B241E]">
            {leftCount} + {rightCount} = {whole}
          </span>
          <button
            type="button"
            aria-label="朗读当前分法"
            onClick={() =>
              void speakText(`左盘 ${leftCount} 个，右盘 ${rightCount} 个，合起来是 ${whole}！`, "zh-CN")
            }
            className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]"
          >
            <Volume2 className="h-5 w-5" />
          </button>
          <span className="rounded-full bg-[#EBF7F0] px-3.5 py-1 text-xs font-extrabold text-[#388660]">
            已集齐 {foundSplits.length} / {totalPossible} 种分法
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Left plate */}
          <div className="flex min-h-[168px] flex-col items-center justify-between rounded-3xl border-2 border-dashed border-[#D96B43]/50 bg-[#FFF9F2] p-4">
            <div className="flex w-full items-center justify-between text-xs font-extrabold text-[#D96B43]">
              <span>左盘子（点图案移到右边 →）</span>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-base">{leftCount}</span>
            </div>
            <div className="my-2 flex flex-wrap items-center justify-center gap-2">
              {Array.from({ length: leftCount }, (_, idx) => (
                <button
                  key={`l-${idx}`}
                  type="button"
                  onClick={() => moveItem(-1)}
                  className="rounded-2xl p-1 transition hover:scale-110 active:scale-95"
                  aria-label="移到右盘"
                >
                  <TokenIllustration iconKey={iconKey} size={46} />
                </button>
              ))}
              {leftCount === 0 && (
                <span className="text-xs font-bold text-[#68594B]/60">空盘子啦</span>
              )}
            </div>
            <button
              type="button"
              disabled={rightCount <= 0}
              onClick={() => moveItem(1)}
              className="rounded-full border border-[#2B241E]/30 bg-white px-3.5 py-1 text-xs font-extrabold text-[#2B241E] disabled:opacity-35"
            >
              ← 从右边搬 1 个过来
            </button>
          </div>

          {/* Right plate */}
          <div className="flex min-h-[168px] flex-col items-center justify-between rounded-3xl border-2 border-dashed border-[#2F72B0]/50 bg-[#F4F9FE] p-4">
            <div className="flex w-full items-center justify-between text-xs font-extrabold text-[#2F72B0]">
              <span>右盘子（← 点图案移到左边）</span>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-base">{rightCount}</span>
            </div>
            <div className="my-2 flex flex-wrap items-center justify-center gap-2">
              {Array.from({ length: rightCount }, (_, idx) => (
                <button
                  key={`r-${idx}`}
                  type="button"
                  onClick={() => moveItem(1)}
                  className="rounded-2xl p-1 transition hover:scale-110 active:scale-95"
                  aria-label="移到左盘"
                >
                  <TokenIllustration iconKey={iconKey} size={46} />
                </button>
              ))}
              {rightCount === 0 && (
                <span className="text-xs font-bold text-[#68594B]/60">空盘子啦</span>
              )}
            </div>
            <button
              type="button"
              disabled={leftCount <= 0}
              onClick={() => moveItem(-1)}
              className="rounded-full border border-[#2B241E]/30 bg-white px-3.5 py-1 text-xs font-extrabold text-[#2B241E] disabled:opacity-35"
            >
              从左边搬 1 个过来 →
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {allFound ? (
            <button
              type="button"
              onClick={() => {
                playTapPop();
                handleSelectWhole(whole < 10 ? whole + 1 : 4);
              }}
              className="animate-pop inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-8 py-3 text-base font-extrabold text-white shadow-sm transition hover:scale-105"
            >
              {whole < 10 ? `🎉 集齐啦！挑战数字 ${whole + 1} →` : "🏆 4–10 全部集齐！再玩一轮数字 4 →"}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCollectSplit}
              className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-3 text-base font-extrabold text-white shadow-sm transition hover:scale-105 active:scale-95"
            >
              <CheckCircle2 className="h-5 w-5" /> 记录这种分法（{leftCount} + {rightCount}）
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              playMarimbaStep(rightCount);
              setLeftCount(rightCount);
              void speakText(`左右交换！变成 ${rightCount} 和 ${leftCount}`, "zh-CN");
            }}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-2.5 text-sm font-extrabold text-[#2B241E] active:scale-95"
          >
            <ArrowLeftRight className="h-4 w-4" /> 左右交换看看
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-2xl bg-[#FEF6E0] px-5 py-3 text-center text-sm font-extrabold text-[#2B241E]">
        {allFound ? (
          <Trophy className="h-5 w-5 shrink-0 text-[#D89216]" />
        ) : (
          <Sparkles className="h-4 w-4 shrink-0 text-[#D96B43]" />
        )}
        <span>{feedback}</span>
      </div>

      <div className="w-full rounded-3xl border-2 border-[#2B241E]/20 bg-[#FAF6EE] p-4">
        <p className="mb-2.5 text-xs font-extrabold text-[#68594B]">
          数字 {whole} 的分法藏宝盒（点亮全部 {totalPossible} 格即发现分合规律）：
        </p>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: totalPossible }, (_, i) => i + 1).map((a) => {
            const b = whole - a;
            const collected = foundSplits.some(([x, y]) => x === a && y === b);
            return (
              <div
                key={a}
                className={`rounded-xl border-2 px-3.5 py-2 text-sm font-extrabold transition ${
                  collected
                    ? "animate-pop border-[#388660] bg-[#EBF7F0] text-[#388660]"
                    : "border-dashed border-[#2B241E]/20 bg-white/70 text-[#68594B]/45"
                }`}
              >
                {collected ? `${a} + ${b} = ${whole}` : `? + ? = ${whole}`}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

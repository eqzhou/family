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
  const [collections, setCollections] = useState<Record<number, Array<[number, number]>>>({});
  const foundSplits = collections[whole] ?? [];
  const [feedback, setFeedback] = useState<string>(
    "点一点果子把它们在左右盘子之间搬家，看看能找出多少种不同的分法！",
  );

  const rightCount = whole - leftCount;
  const totalPossible = whole - 1;
  const allFound = foundSplits.length >= totalPossible;
  const nextWhole = [...TARGET_WHOLES.filter((n) => n > whole), ...TARGET_WHOLES.filter((n) => n < whole)]
    .find((n) => (collections[n]?.length ?? 0) < n - 1);

  const handleSelectWhole = (nextWhole: number) => {
    if (nextWhole === whole) return;
    setWhole(nextWhole);
    setLeftCount(1);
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
    setCollections((prev) => ({ ...prev, [whole]: updated }));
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
            aria-pressed={whole === n}
            className={`size-11 rounded-full border-2 border-[#2B241E] text-sm font-extrabold transition ${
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
            aria-pressed={iconKey === ic.key}
            className={`inline-flex min-h-11 items-center gap-1 rounded-full border border-[#2B241E]/30 px-2.5 py-1 text-xs font-bold ${
              iconKey === ic.key ? "bg-[#EBF7F0] border-[#388660]" : "bg-[#FFFDF8]"
            }`}
          >
            <TokenIllustration iconKey={ic.key} size={20} />
            {ic.label}
          </button>
        ))}
      </div>

      <div className="w-full rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-2 sm:p-6">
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

        <div className="grid grid-cols-2 gap-2 sm:gap-4">
          {/* Left plate */}
          <div className="flex min-h-[168px] flex-col items-center justify-between rounded-3xl border-2 border-dashed border-[#D96B43]/50 bg-[#FFF9F2] p-1 sm:p-4">
            <div className="flex w-full items-center justify-between text-xs font-extrabold text-[#D96B43]">
              <span>左盘</span>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-base">{leftCount}</span>
            </div>
            <div className="my-2 flex flex-wrap items-center justify-center gap-1 sm:gap-2">
              {Array.from({ length: leftCount }, (_, idx) => (
                <button
                  key={`l-${idx}`}
                  type="button"
                  onClick={() => moveItem(-1)}
                  className="rounded-2xl transition max-sm:[&>img]:size-11! hover:scale-110 active:scale-95"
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
              className="min-h-11 rounded-full border border-[#2B241E]/30 bg-white px-1 py-1 text-xs font-extrabold text-[#2B241E] disabled:opacity-35"
            >
              ← 搬到左盘
            </button>
          </div>

          {/* Right plate */}
          <div className="flex min-h-[168px] flex-col items-center justify-between rounded-3xl border-2 border-dashed border-[#2F72B0]/50 bg-[#F4F9FE] p-1 sm:p-4">
            <div className="flex w-full items-center justify-between text-xs font-extrabold text-[#2F72B0]">
              <span>右盘</span>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-base">{rightCount}</span>
            </div>
            <div className="my-2 flex flex-wrap items-center justify-center gap-1 sm:gap-2">
              {Array.from({ length: rightCount }, (_, idx) => (
                <button
                  key={`r-${idx}`}
                  type="button"
                  onClick={() => moveItem(1)}
                  className="rounded-2xl transition max-sm:[&>img]:size-11! hover:scale-110 active:scale-95"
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
              className="min-h-11 rounded-full border border-[#2B241E]/30 bg-white px-1 py-1 text-xs font-extrabold text-[#2B241E] disabled:opacity-35"
            >
              搬到右盘 →
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {allFound && !nextWhole ? (
            <p role="status" className="font-bold text-[#225C3E]">4–10 的分法都找到了，休息一下吧！</p>
          ) : allFound && nextWhole ? (
            <button
              type="button"
              onClick={() => {
                playTapPop();
                handleSelectWhole(nextWhole);
              }}
              className="animate-pop inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-8 py-3 text-base font-extrabold text-white shadow-sm transition hover:scale-105"
            >
              集齐啦！试试数字 {nextWhole} →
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

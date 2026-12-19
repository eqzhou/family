import { ArrowLeftRight, CheckCircle2, Sparkles, Trophy, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText } from "../../speech/speechBridge";
import { playFanfare, playGentleNudge, playMarimbaStep, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";
import { PlateSplitGuessPanel } from "./PlateSplitGuessPanel";
import { PlateSplitTriplePanel } from "./PlateSplitTriplePanel";

interface Props {
  childId: string;
  onStarEarned: () => void;
  onBonusStar?: (reasonZh: string, sourceKey: string) => void;
  onRestBack?: () => void;
}

type PlateMode = "free" | "guess" | "triple";
const BASIC_WHOLES = [4, 5, 6, 7, 8, 9, 10] as const;
const TEEN_WHOLES = [11, 12, 13, 14, 15, 16, 18, 20] as const;

function badgeStorageKey(childId: string): string {
  return `family_plate_split_badges_v1_${childId}`;
}

function loadBadges(childId: string): number[] {
  try {
    const raw = window.localStorage.getItem(badgeStorageKey(childId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is number => typeof x === "number") : [];
  } catch {
    return [];
  }
}

function saveBadges(childId: string, badges: number[]): void {
  try {
    window.localStorage.setItem(badgeStorageKey(childId), JSON.stringify(Array.from(new Set(badges)).sort((a, b) => a - b)));
  } catch {
    // Ignore storage quota errors
  }
}

export function PlateSplitLab({ childId, onStarEarned, onBonusStar, onRestBack }: Props): ReactElement {
  const [mode, setMode] = useState<PlateMode>("free");
  const [rangeMode, setRangeMode] = useState<"basic" | "teen">("basic");
  const [whole, setWhole] = useState<number>(6);
  const [iconKey, setIconKey] = useState<string>("strawberry");
  const [leftCount, setLeftCount] = useState<number>(1);
  const [collections, setCollections] = useState<Record<number, Array<[number, number]>>>({});
  const [unlockedBadges, setUnlockedBadges] = useState<number[]>(() => loadBadges(childId));
  const [feedback, setFeedback] = useState("把果子在左右盘搬家，集齐一个数字的全部拆法即可点亮徽章并得星星！");

  useEffect(() => {
    setUnlockedBadges(loadBadges(childId));
  }, [childId]);

  const targetWholes: readonly number[] = rangeMode === "basic" ? BASIC_WHOLES : TEEN_WHOLES;
  const foundSplits = collections[whole] ?? [];
  const rightCount = whole - leftCount;
  const totalPossible = whole - 1;
  const allFound = foundSplits.length >= totalPossible || unlockedBadges.includes(whole);

  const handleSelectWhole = (nextWhole: number) => {
    if (nextWhole === whole) return;
    setWhole(nextWhole);
    setLeftCount(1);
    setFeedback(`我们来找一找 ${nextWhole} 的全部拆法吧！`);
  };

  const moveItem = (deltaLeft: 1 | -1) => {
    const next = Math.max(0, Math.min(whole, leftCount + deltaLeft));
    if (next !== leftCount) {
      setLeftCount(next);
      playMarimbaStep(next);
    }
  };

  const handleCollectSplit = () => {
    if (leftCount === 0 || rightCount === 0) {
      playGentleNudge();
      setFeedback("两个盘子里都至少放 1 个好朋友再来收藏哦！");
      return;
    }
    if (foundSplits.some(([a, b]) => a === leftCount && b === rightCount)) {
      playGentleNudge();
      setFeedback(`${leftCount} 和 ${rightCount} 已经收藏过啦！换个摆法试试！`);
      return;
    }
    const updated = [...foundSplits, [leftCount, rightCount] as [number, number]].sort((x, y) => x[0] - y[0]);
    setCollections((prev) => ({ ...prev, [whole]: updated }));
    const finishedNow = updated.length >= totalPossible;
    if (finishedNow) {
      playFanfare();
      const nextBadges = Array.from(new Set([...unlockedBadges, whole]));
      setUnlockedBadges(nextBadges);
      saveBadges(childId, nextBadges);
      const msg = `🎉 集齐了数字 ${whole} 的全部 ${totalPossible} 种分法！解锁【${whole} 分合徽章】！`;
      setFeedback(msg);
      void speakText(msg, "zh-CN");
      if (onBonusStar) {
        onBonusStar(`集齐数字 ${whole} 全部分法徽章`, `plate_badge:${childId}:${whole}`);
      } else {
        onStarEarned();
      }
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "plate_split",
        correct: true,
        attemptNumber: 1,
        detailNote: `badge_complete_${whole}`,
      });
    } else {
      playSuccessChime();
      const msg = `收进藏宝盒：${leftCount} + ${rightCount} = ${whole}！还差 ${totalPossible - updated.length} 种即可解锁徽章！`;
      setFeedback(msg);
      void speakText(msg, "zh-CN");
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {([
          ["free", "自由藏宝盒"],
          ["guess", "魔术遮盖猜一猜"],
          ["triple", "三盘拆分"],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={mode === key}
            onClick={() => { playTapPop(); setMode(key); }}
            className={`tactile-btn rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
              mode === key ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]" : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
            }`}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            playTapPop();
            const next = rangeMode === "basic" ? "teen" : "basic";
            setRangeMode(next);
            setWhole(next === "basic" ? 6 : 12);
            setLeftCount(1);
          }}
          className="rounded-full border border-[#2B241E]/30 bg-[#FAF6EE] px-3 py-1.5 text-xs font-extrabold text-[#68594B]"
        >
          {rangeMode === "basic" ? "范围 4–10（切 11–20）" : "范围 11–20（切 4–10）"}
        </button>
      </div>

      {mode === "guess" ? (
        <PlateSplitGuessPanel
          childId={childId}
          rangeMode={rangeMode}
          onStarEarned={onStarEarned}
          onRestBack={onRestBack}
          onFeedback={setFeedback}
        />
      ) : mode === "triple" ? (
        <div className="flex w-full flex-col items-center gap-3">
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {targetWholes.filter((n) => n >= 6).map((n) => (
              <button key={n} type="button" onClick={() => handleSelectWhole(n)} className={`size-10 rounded-full border-2 border-[#2B241E] text-sm font-extrabold ${whole === n ? "bg-[#F6D58E]" : "bg-white"}`}>
                {n}
              </button>
            ))}
          </div>
          <PlateSplitTriplePanel childId={childId} whole={whole} iconKey={iconKey} onStarEarned={onStarEarned} onFeedback={setFeedback} />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {targetWholes.map((n) => {
              const badged = unlockedBadges.includes(n);
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => handleSelectWhole(n)}
                  aria-pressed={whole === n}
                  className={`relative size-11 rounded-full border-2 text-sm font-extrabold transition ${
                    whole === n ? "scale-105 border-[#2B241E] bg-[#F6D58E]" : badged ? "border-[#388660] bg-[#EBF7F0] text-[#225C3E]" : "border-[#2B241E]/40 bg-[#FFFDF8]"
                  }`}
                >
                  {n}
                  {badged && <span className="absolute -right-1 -top-1 text-[10px]">🏅</span>}
                </button>
              );
            })}
            <button type="button" onClick={() => setIconKey((k) => (k === "strawberry" ? "apple" : "strawberry"))} className="ml-2 inline-flex min-h-10 items-center gap-1 rounded-full border border-[#2B241E]/25 bg-white px-2.5 text-xs font-bold">
              <TokenIllustration iconKey={iconKey} size={18} /> 换果子
            </button>
          </div>

          <div className="w-full rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-center gap-3">
              <span className="rounded-2xl bg-[#F3EAD8] px-5 py-1.5 text-2xl font-extrabold text-[#2B241E]">
                {leftCount} + {rightCount} = {whole}
              </span>
              <button type="button" aria-label="朗读" onClick={() => void speakText(`左盘 ${leftCount}，右盘 ${rightCount}，合起来 ${whole}`, "zh-CN")} className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]">
                <Volume2 className="h-4 w-4" />
              </button>
              <span className="rounded-full bg-[#EBF7F0] px-3 py-1 text-xs font-extrabold text-[#388660]">
                已收集 {foundSplits.length} / {totalPossible}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "左盘", count: leftCount, cls: "border-[#D96B43]/50 bg-[#FFF9F2]", dir: -1 as const },
                { label: "右盘", count: rightCount, cls: "border-[#2F72B0]/50 bg-[#F4F9FE]", dir: 1 as const },
              ].map((plate) => (
                <div key={plate.label} className={`flex min-h-[150px] flex-col items-center justify-between rounded-2xl border-2 border-dashed p-3 ${plate.cls}`}>
                  <span className="text-xs font-extrabold text-[#2B241E]">{plate.label}：{plate.count}</span>
                  <div className="my-2 flex flex-wrap justify-center gap-1">
                    {Array.from({ length: plate.count }, (_, idx) => (
                      <button key={idx} type="button" onClick={() => moveItem(plate.dir)} className="rounded-lg transition active:scale-90">
                        <TokenIllustration iconKey={iconKey} size={whole > 10 ? 26 : 38} />
                      </button>
                    ))}
                  </div>
                  <button type="button" onClick={() => moveItem(plate.dir === -1 ? 1 : -1)} className="rounded-full border border-[#2B241E]/25 bg-white px-2.5 py-1 text-[11px] font-bold">
                    {plate.dir === -1 ? "← 搬进来" : "搬进来 →"}
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <button type="button" onClick={handleCollectSplit} className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#388660] px-6 py-2.5 text-sm font-extrabold text-white active:scale-95">
                <CheckCircle2 className="h-4 w-4" /> 收进藏宝盒（{leftCount}+{rightCount}）
              </button>
              <button type="button" onClick={() => { playMarimbaStep(rightCount); setLeftCount(rightCount); }} className="inline-flex items-center gap-1 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-2 text-xs font-extrabold">
                <ArrowLeftRight className="h-4 w-4" /> 交换左右
              </button>
            </div>
          </div>

          <div className="w-full rounded-2xl border border-[#2B241E]/20 bg-[#FAF6EE] p-3.5">
            <p className="mb-2 text-xs font-extrabold text-[#68594B]">
              数字 {whole} 藏宝盒（已解锁徽章：{unlockedBadges.join("、") || "暂无"}）：
            </p>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: totalPossible }, (_, i) => i + 1).map((a) => {
                const b = whole - a;
                const got = foundSplits.some(([x, y]) => x === a && y === b);
                return (
                  <span key={a} className={`rounded-xl border px-2.5 py-1 text-xs font-extrabold ${got ? "border-[#388660] bg-[#EBF7F0] text-[#225C3E]" : "border-dashed border-[#2B241E]/20 bg-white/70 text-[#68594B]/45"}`}>
                    {got ? `${a}+${b}=${whole}` : `?+?=${whole}`}
                  </span>
                );
              })}
            </div>
          </div>
        </>
      )}

      <div className="flex items-center gap-2 rounded-2xl bg-[#FEF6E0] px-5 py-3 text-center text-sm font-extrabold text-[#2B241E]">
        {allFound && mode === "free" ? <Trophy className="h-5 w-5 shrink-0 text-[#D89216]" /> : <Sparkles className="h-4 w-4 shrink-0 text-[#D96B43]" />}
        <span>{feedback}</span>
      </div>
    </div>
  );
}

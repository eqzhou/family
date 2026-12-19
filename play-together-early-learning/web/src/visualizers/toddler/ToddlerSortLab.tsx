import { RefreshCw, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playFanfare, playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import type { ToddlerTier } from "../../views/ToddlerPlaygroundView";
import { TokenIllustration } from "../SvgIcons";
import { shuffleList } from "./toddlerShapeUtils";
import { type BucketSlot, SORT_THEMES, type SortItem } from "./toddlerSortThemes";

interface Props {
  childId: string;
  tier: ToddlerTier;
  onStarEarned: () => void;
}

export function ToddlerSortLab({ childId, tier, onStarEarned }: Props): ReactElement {
  const availableThemes = tier === "2yo" ? SORT_THEMES.filter((t) => t.buckets.length === 2) : SORT_THEMES;
  const [themeId, setThemeId] = useState<string>(availableThemes[0].id);
  const theme = availableThemes.find((t) => t.id === themeId) ?? availableThemes[0];
  const [shuffledItems, setShuffledItems] = useState<SortItem[]>(() => shuffleList(theme.items));
  const [itemIdx, setItemIdx] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [bags, setBags] = useState<Record<BucketSlot, string[]>>({ a: [], b: [], c: [] });
  const [done, setDone] = useState(false);
  const [comparePicked, setComparePicked] = useState(false);
  const [roundsDone, setRoundsDone] = useState(0);
  const [feedbackTone, setFeedbackTone] = useState<"ok" | "retry">("ok");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    setShuffledItems(shuffleList(theme.items));
    setItemIdx(0);
    setWrongCount(0);
    setBags({ a: [], b: [], c: [] });
    setDone(false);
    setComparePicked(false);
    setFeedbackTone("ok");
    setFeedback("");
    void speakText(theme.voicePrompt, "zh-CN");
    return () => stopSpeaking();
  }, [theme]);

  const currentItem = shuffledItems[itemIdx] ?? null;
  const maxBagCount = Math.max(...theme.buckets.map((b) => bags[b.slot].length));
  const isTie = theme.buckets.every((b) => bags[b.slot].length === maxBagCount);

  const handlePutBucket = (slot: BucketSlot) => {
    if (done || !currentItem) return;
    if (currentItem.bucket === slot) {
      setFeedbackTone("ok");
      setBags((prev) => ({ ...prev, [slot]: [...prev[slot], currentItem.icon] }));
      const nextIdx = itemIdx + 1;
      if (nextIdx >= shuffledItems.length) {
        playFanfare();
        setDone(true);
        setRoundsDone((r) => r + 1);
        const msg = "全部分进家啦！数一数哪一个篮子里宝贝最多呢？";
        setFeedback(msg);
        onStarEarned();
        void speakText(msg, "zh-CN");
        apiClient.recordMathLabPracticeSafe(childId, { skillId: "toddler_sort", correct: true, attemptNumber: wrongCount + 1, detailNote: theme.id });
      } else {
        playSuccessChime();
        setItemIdx(nextIdx);
        setFeedback(`放对啦！${currentItem.name}进篮子啰！`);
        void speakText(`放对啦，${currentItem.name}！`, "zh-CN");
      }
    } else {
      playGentleNudge();
      const nw = wrongCount + 1;
      setWrongCount(nw);
      setFeedbackTone("retry");
      const targetMeta = theme.buckets.find((b) => b.slot === currentItem.bucket);
      setFeedback(`再看看哦，${currentItem.name}应该去【${targetMeta?.label}】篮子！`);
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "toddler_sort", correct: false, attemptNumber: nw, detailNote: `miss_${theme.id}` });
    }
  };

  const handleNextTheme = () => {
    const idx = availableThemes.findIndex((t) => t.id === theme.id);
    const next = availableThemes[(idx + 1) % availableThemes.length];
    playTapPop();
    setThemeId(next.id);
  };

  const altTheme = theme.switchRulePairId
    ? availableThemes.find((t) => t.id === theme.switchRulePairId)
    : undefined;

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {availableThemes.map((t) => (
          <button key={t.id} type="button" onClick={() => { playTapPop(); setThemeId(t.id); }} className={`rounded-full border px-3 py-1 text-[11px] font-extrabold sm:text-xs ${theme.id === t.id ? "border-[#2B241E] bg-[#F6D58E]" : "border-[#2B241E]/25 bg-[#FFFDF8]"}`}>
            {t.title}
          </button>
        ))}
        <button type="button" aria-label="再听一遍" onClick={() => void speakText(theme.voicePrompt, "zh-CN")} className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2B241E]/30 bg-[#FEF6E0]">
          <Volume2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex min-h-[150px] w-full max-w-md flex-col items-center justify-center rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 text-center shadow-sm">
        {done ? (
          <div className="animate-pop flex flex-col items-center gap-2.5">
            <span className="text-lg font-extrabold text-[#388660]">
              🎉 分类完成（已通关 {roundsDone} 组）！
            </span>
            {!comparePicked && !isTie ? (
              <div className="flex flex-col items-center gap-2">
                <p className="text-xs font-extrabold text-[#68594B]">
                  收尾小问答：{theme.buckets.map((b) => `${b.label} ${bags[b.slot].length} 个`).join("，")}，哪个最多？
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {theme.buckets.map((b) => (
                    <button key={b.slot} type="button" onClick={() => {
                      if (bags[b.slot].length === maxBagCount) {
                        playSuccessChime();
                        setComparePicked(true);
                        setFeedback(`眼神超准！【${b.label}】最多（${maxBagCount} 个）！`);
                      } else {
                        playGentleNudge();
                        setFeedback(`数数看哪个篮子里数量更大哦！`);
                      }
                    }} className="rounded-full border border-[#2B241E] bg-[#FEF6E0] px-3 py-1 text-xs font-extrabold">
                      {b.label}（{bags[b.slot].length}）
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs font-bold text-[#68594B]">
                {isTie ? "每个篮子一样多，刚刚好！" : "比多少也答对啦！"}
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              {altTheme && (
                <button type="button" onClick={() => { playTapPop(); setThemeId(altTheme.id); }} className="inline-flex items-center gap-1 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-2 text-xs font-extrabold">
                  <RefreshCw className="h-3.5 w-3.5" /> 换个规则再分一次
                </button>
              )}
              <button type="button" onClick={handleNextTheme} className="rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-5 py-2 text-xs font-extrabold text-white">
                玩下一组 →
              </button>
            </div>
          </div>
        ) : currentItem && (
          <div key={`${theme.id}-${itemIdx}`} className="animate-pop flex flex-col items-center gap-1.5">
            <span className="rounded-full bg-[#FAF6EE] px-3 py-0.5 text-xs font-extrabold text-[#68594B]">
              第 {itemIdx + 1} / {shuffledItems.length} 个
            </span>
            <TokenIllustration iconKey={currentItem.icon} size={92} />
            <span className="text-xl font-extrabold text-[#2B241E]">{currentItem.name}</span>
          </div>
        )}
      </div>

      <div className={`grid w-full max-w-2xl gap-3 ${theme.buckets.length === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2"}`}>
        {theme.buckets.map((bucket) => (
          <button
            key={bucket.slot}
            type="button"
            disabled={done}
            onClick={() => handlePutBucket(bucket.slot)}
            className={`flex min-h-[146px] flex-col items-center justify-between gap-2 rounded-3xl border-2 p-3.5 shadow-sm transition hover:-translate-y-0.5 active:scale-95 ${bucket.bg}`}
          >
            <div className="flex items-center gap-1.5">
              <TokenIllustration iconKey={bucket.icon} size={32} />
              <span className="text-sm font-extrabold text-[#2B241E] sm:text-base">{bucket.label}</span>
            </div>
            <div className="flex flex-wrap justify-center gap-1">
              {bags[bucket.slot].map((ic, i) => (
                <TokenIllustration key={i} iconKey={ic} size={28} />
              ))}
            </div>
            <span className="rounded-full bg-white px-3 py-0.5 text-[11px] font-extrabold text-[#2B241E]">
              放这里（{bags[bucket.slot].length}）
            </span>
          </button>
        ))}
      </div>

      {feedback && (
        <div className={`animate-pop flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${feedbackTone === "ok" ? "bg-[#EBF7F0] text-[#225C3E]" : "bg-[#FFF5EE] text-[#D96B43]"}`}>
          <Sparkles className={`h-4 w-4 shrink-0 ${feedbackTone === "ok" ? "text-[#388660]" : "text-[#D96B43]"}`} />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
}

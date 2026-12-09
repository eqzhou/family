import { Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import {
  playFanfare,
  playGentleNudge,
  playMarimbaStep,
  playTapPop,
} from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

const SIZE_FRIENDS = [
  { key: "bear", name: "小熊", unit: "只" },
  { key: "duck", name: "小黄鸭", unit: "只" },
  { key: "strawberry", name: "草莓", unit: "颗" },
  { key: "dino", name: "小恐龙", unit: "只" },
  { key: "apple", name: "红苹果", unit: "个" },
] as const;

interface SizeToken {
  rank: 0 | 1 | 2; // 0 = smallest, 1 = medium, 2 = biggest
  px: number;
  label: string;
}

const SIZE_LEVELS: SizeToken[] = [
  { rank: 0, px: 34, label: "最小" },
  { rank: 1, px: 52, label: "中等" },
  { rank: 2, px: 70, label: "最大" },
];

const ALL_PERMS: Array<[0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2]> = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];

interface SizeRound {
  iconKey: string;
  friendName: string;
  unit: string;
  ascending: boolean; // true: small -> big, false: big -> small
  shuffled: SizeToken[];
}

function buildRound(): SizeRound {
  const friend = SIZE_FRIENDS[Math.floor(Math.random() * SIZE_FRIENDS.length)] ?? SIZE_FRIENDS[0];
  const ascending = Math.random() >= 0.4;
  const targetKey = ascending ? "012" : "210";
  const choices = ALL_PERMS.filter((p) => p.join("") !== targetKey);
  const picked = choices[Math.floor(Math.random() * choices.length)] ?? [1, 0, 2];
  return {
    iconKey: friend.key,
    friendName: friend.name,
    unit: friend.unit,
    ascending,
    shuffled: picked.map((r) => SIZE_LEVELS[r] ?? SIZE_LEVELS[0]),
  };
}

export function ToddlerSizeOrderLab({ childId, onStarEarned }: Props): ReactElement {
  const [round, setRound] = useState<SizeRound>(() => buildRound());
  const [placed, setPlaced] = useState<SizeToken[]>([]);
  const [solved, setSolved] = useState(false);
  const [feedback, setFeedback] = useState("");

  const promptText = round.ascending
    ? `帮三${round.unit}${round.friendName}排排队！请按【从小到大】的顺序，先点最小的！`
    : `帮三${round.unit}${round.friendName}排排队！请按【从大到小】的顺序，先点最大的！`;

  const startNext = useCallback(() => {
    const r = buildRound();
    setRound(r);
    setPlaced([]);
    setSolved(false);
    setFeedback("");
    const msg = r.ascending
      ? `帮三${r.unit}${r.friendName}从小到大排排队！先点最小的！`
      : `帮三${r.unit}${r.friendName}从大到小排排队！先点最大的！`;
    void speakText(msg, "zh-CN");
  }, []);

  useEffect(() => {
    void speakText(promptText, "zh-CN");
    return () => stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const expectedOrder: Array<0 | 1 | 2> = round.ascending ? [0, 1, 2] : [2, 1, 0];
  const nextExpectedRank = expectedOrder[placed.length];

  const handleTapCandidate = (tok: SizeToken) => {
    if (solved || placed.some((p) => p.rank === tok.rank)) return;
    if (tok.rank === nextExpectedRank) {
      const updated = [...placed, tok];
      setPlaced(updated);
      playMarimbaStep(updated.length * 2 - 1);
      if (updated.length === 3) {
        playFanfare();
        setSolved(true);
        const orderName = round.ascending ? "从小到大" : "从大到小";
        const msg = `排得太整齐啦！三${round.unit}${round.friendName}按${orderName}站好队啰！`;
        setFeedback(msg);
        onStarEarned();
        void speakText(msg, "zh-CN");
        apiClient.recordMathLabPracticeSafe(childId, {
          skillId: "toddler_size",
          correct: true,
          detailNote: `${round.iconKey}_${round.ascending ? "asc" : "desc"}`,
        });
      } else {
        const nextWord =
          updated.length === 1
            ? "中间大小"
            : round.ascending
              ? "最大的"
              : "最小的";
        setFeedback(`选对啦！接下来点【${nextWord}】那一${round.unit}吧！`);
        void speakText(`真棒！接下来点${nextWord}！`, "zh-CN");
      }
    } else {
      playGentleNudge();
      const targetWord =
        placed.length === 0
          ? round.ascending
            ? "最小的"
            : "最大的"
          : placed.length === 1
            ? "中间大小的"
            : round.ascending
              ? "最大的"
              : "最小的";
      const msg = `仔细比一比个头哦，这一步要先找【${targetWord}】那一${round.unit}！`;
      setFeedback(msg);
      void speakText(msg, "zh-CN");
    }
  };

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex items-center justify-center gap-3">
        <p className="text-center text-base font-extrabold text-[#2B241E] sm:text-lg">
          {promptText}
        </p>
        <button
          type="button"
          aria-label="再听一遍"
          onClick={() => void speakText(promptText, "zh-CN")}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]"
        >
          <Volume2 className="h-5 w-5" />
        </button>
      </div>

      {/* Stepped podium display */}
      <div className="flex w-full max-w-xl flex-col items-center gap-3 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-3.5 sm:p-5">
        <span className="rounded-full bg-[#FEF6E0] px-4 py-1 text-xs font-extrabold text-[#2B241E]">
          排队领奖台（{round.ascending ? "小 → 中 → 大" : "大 → 中 → 小"}）
        </span>

        <div className="grid w-full grid-cols-3 items-end gap-2 pt-2 sm:gap-3">
          {[0, 1, 2].map((slotIdx) => {
            const item = placed[slotIdx];
            const slotLabel =
              slotIdx === 0
                ? round.ascending
                  ? "1. 最小"
                  : "1. 最大"
                : slotIdx === 1
                  ? "2. 中等"
                  : round.ascending
                    ? "3. 最大"
                    : "3. 最小";
            return (
              <div
                key={slotIdx}
                className={`flex min-h-[120px] flex-col items-center justify-end gap-2 overflow-hidden rounded-2xl border-2 p-2 sm:min-h-[138px] sm:p-3 ${
                  item
                    ? "animate-pop border-[#388660] bg-[#EBF7F0]"
                    : "border-dashed border-[#2B241E]/25 bg-[#FAF6EE]"
                }`}
              >
                {item ? (
                  <TokenIllustration iconKey={round.iconKey} size={item.px} />
                ) : (
                  <span className="mb-6 text-2xl font-extrabold text-[#68594B]/35">?</span>
                )}
                <span className="whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[11px] font-extrabold text-[#2B241E] sm:px-2.5 sm:text-xs">
                  {slotLabel}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Candidates row */}
      {!solved ? (
        <div className="grid w-full max-w-xl grid-cols-3 items-end gap-2 sm:gap-3">
          {round.shuffled.map((tok) => {
            const used = placed.some((p) => p.rank === tok.rank);
            return (
              <button
                key={tok.rank}
                type="button"
                disabled={used}
                onClick={() => handleTapCandidate(tok)}
                className={`flex min-h-[112px] flex-col items-center justify-center overflow-hidden rounded-3xl border-2 p-2 transition active:scale-95 sm:min-h-[132px] sm:p-3 ${
                  used
                    ? "border-dashed border-[#2B241E]/15 bg-[#FAF6EE]/50 opacity-25"
                    : "border-[#2B241E] bg-[#FFFDF8] shadow-sm hover:-translate-y-1 hover:bg-[#FFF9EB]"
                }`}
              >
                <TokenIllustration iconKey={round.iconKey} size={tok.px} />
              </button>
            );
          })}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            playTapPop();
            startNext();
          }}
          className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-8 py-3.5 text-lg font-extrabold text-white"
        >
          再给下一组排排队 →
        </button>
      )}

      {feedback && (
        <div
          className={`animate-pop flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${
            solved ? "bg-[#EBF7F0] text-[#388660]" : "bg-[#FFF5EE] text-[#D96B43]"
          }`}
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
}

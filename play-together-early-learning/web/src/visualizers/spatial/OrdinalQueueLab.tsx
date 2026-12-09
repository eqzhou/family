import { CheckCircle2, Eye, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import {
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

interface AnimalItem {
  key: string;
  name: string;
}

const ANIMAL_POOL: AnimalItem[] = [
  { key: "duck", name: "小黄鸭" },
  { key: "rabbit", name: "小兔子" },
  { key: "dino", name: "小恐龙" },
  { key: "cat", name: "小橘猫" },
  { key: "dog", name: "小狗狗" },
  { key: "bear", name: "小棕熊" },
  { key: "frog", name: "小青蛙" },
  { key: "pig", name: "小粉猪" },
  { key: "fox", name: "小狐狸" },
];

type ChallengeKind = "pick_nth_left" | "pick_nth_right" | "pick_first_k" | "count_before";

interface QueueChallenge {
  animals: AnimalItem[];
  kind: ChallengeKind;
  targetIdx: number;
  countK: number;
  promptZh: string;
}

function createChallenge(): QueueChallenge {
  const shuffled = [...ANIMAL_POOL].sort(() => Math.random() - 0.5).slice(0, 6);
  const kinds: ChallengeKind[] = [
    "pick_nth_left",
    "pick_nth_right",
    "pick_first_k",
    "count_before",
  ];
  const kind = kinds[Math.floor(Math.random() * kinds.length)] ?? "pick_nth_left";

  if (kind === "pick_nth_left") {
    const nth = Math.floor(Math.random() * 5) + 1; // 1..5
    return {
      animals: shuffled,
      kind,
      targetIdx: nth - 1,
      countK: nth,
      promptZh: `看清楚方向！从【左边】数，第 ${nth} 只小动物是谁？点一点它！`,
    };
  }
  if (kind === "pick_nth_right") {
    const nth = Math.floor(Math.random() * 4) + 1; // 1..4
    return {
      animals: shuffled,
      kind,
      targetIdx: shuffled.length - nth,
      countK: nth,
      promptZh: `转弯看右边！从【右边】数，第 ${nth} 只小动物是谁？点一点它！`,
    };
  }
  if (kind === "pick_first_k") {
    const k = Math.floor(Math.random() * 3) + 2; // 2..4
    return {
      animals: shuffled,
      kind,
      targetIdx: k - 1,
      countK: k,
      promptZh: `注意‘几个’和‘第几个’的区别！请把左边【前 ${k} 只】小动物全部点亮！`,
    };
  }
  const idx = Math.floor(Math.random() * 4) + 1; // 1..4 so 1..4 animals before
  const focus = shuffled[idx] ?? shuffled[1];
  return {
    animals: shuffled,
    kind,
    targetIdx: idx,
    countK: idx,
    promptZh: `找一找${focus.name}排在哪里，它的【左边前面】一共有几只小动物？`,
  };
}

export function OrdinalQueueLab({ childId, onStarEarned }: Props): ReactElement {
  const [challenge, setChallenge] = useState<QueueChallenge>(() => createChallenge());
  const [selectedSet, setSelectedSet] = useState<number[]>([]);
  const [showOrderHint, setShowOrderHint] = useState(false);
  const [solved, setSolved] = useState(false);
  const [feedback, setFeedback] = useState("");

  const startFresh = useCallback(() => {
    const next = createChallenge();
    setChallenge(next);
    setSelectedSet([]);
    setShowOrderHint(false);
    setSolved(false);
    setFeedback("");
    void speakText(next.promptZh, "zh-CN");
  }, []);

  useEffect(() => {
    void speakText(challenge.promptZh, "zh-CN");
    return () => stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTapAnimal = (idx: number) => {
    if (solved) return;
    if (challenge.kind === "count_before") {
      playMarimbaStep(idx);
      return;
    }

    if (challenge.kind === "pick_first_k") {
      playMarimbaStep(idx);
      setSelectedSet((prev) =>
        prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx].sort((a, b) => a - b),
      );
      return;
    }

    if (idx === challenge.targetIdx) {
      playSuccessChime();
      setSelectedSet([idx]);
      setSolved(true);
      const animal = challenge.animals[idx];
      const dirText = challenge.kind === "pick_nth_left" ? "左边" : "右边";
      const msg = `眼神太准啦！从${dirText}数第 ${challenge.countK} 只正好是${animal?.name}！`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "ordinal_queue",
        correct: true,
        detailNote: challenge.kind,
      });
    } else {
      playGentleNudge();
      const dirText = challenge.kind === "pick_nth_left" ? "最左边" : "最右边";
      const msg = `再从${dirText}第 1 只开始，一只一只点着数到第 ${challenge.countK} 只试试！`;
      setFeedback(msg);
      void speakText(msg, "zh-CN");
    }
  };

  const handleCheckFirstK = () => {
    if (solved) return;
    const expected = Array.from({ length: challenge.countK }, (_, i) => i);
    const match =
      selectedSet.length === expected.length && expected.every((v, i) => selectedSet[i] === v);
    if (match) {
      playSuccessChime();
      setSolved(true);
      const msg = `完全分清楚啦！‘前 ${challenge.countK} 只’是一共点亮 ${challenge.countK} 只小动物哦！`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "ordinal_queue",
        correct: true,
        detailNote: `first_${challenge.countK}`,
      });
    } else {
      playGentleNudge();
      const msg = `要从最左边第 1 只开始，连续把前面一共 ${challenge.countK} 只都点亮哦！`;
      setFeedback(msg);
      void speakText(msg, "zh-CN");
    }
  };

  const handleAnswerBeforeCount = (ans: number) => {
    if (solved) return;
    if (ans === challenge.countK) {
      playSuccessChime();
      setSolved(true);
      const focus = challenge.animals[challenge.targetIdx];
      const msg = `真会观察！${focus?.name}排在左边第 ${challenge.targetIdx + 1} 只，所以它前面正好有 ${ans} 只！`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "ordinal_queue",
        correct: true,
        detailNote: `before_${ans}`,
      });
    } else {
      playGentleNudge();
      const focus = challenge.animals[challenge.targetIdx];
      const msg = `不算${focus?.name}自己哦！只数站在它左边前面的小动物有几只？`;
      setFeedback(msg);
      void speakText(msg, "zh-CN");
    }
  };

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex items-center justify-center gap-3">
        <p className="text-center text-base font-extrabold text-[#2B241E] sm:text-lg">
          {challenge.promptZh}
        </p>
        <button
          type="button"
          aria-label="再听一遍题目"
          onClick={() => void speakText(challenge.promptZh, "zh-CN")}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]"
        >
          <Volume2 className="h-5 w-5" />
        </button>
      </div>

      <div className="w-full rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 sm:p-6">
        <div className="mb-3 flex items-center justify-between text-xs font-extrabold">
          <span
            className={`rounded-full px-3 py-1 ${
              challenge.kind !== "pick_nth_right"
                ? "bg-[#DDF2E5] text-[#225C3E]"
                : "bg-[#FAF6EE] text-[#68594B]"
            }`}
          >
            ← 左边起点
          </span>
          <button
            type="button"
            onClick={() => {
              playTapPop();
              setShowOrderHint((v) => !v);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/20 bg-[#FAF6EE] px-2.5 py-1 text-[11px] font-bold text-[#68594B]"
          >
            <Eye className="h-3.5 w-3.5" /> {showOrderHint ? "隐藏序号" : "看序号提示"}
          </button>
          <span
            className={`rounded-full px-3 py-1 ${
              challenge.kind === "pick_nth_right"
                ? "bg-[#DCEAF7] text-[#204E7A]"
                : "bg-[#FAF6EE] text-[#68594B]"
            }`}
          >
            右边起点 →
          </span>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="flex min-w-[500px] items-stretch justify-between gap-2">
            {challenge.animals.map((an, idx) => {
              const isPicked = selectedSet.includes(idx);
              const isFocus = challenge.kind === "count_before" && idx === challenge.targetIdx;
              const isBeforeHighlight =
                solved && challenge.kind === "count_before" && idx < challenge.targetIdx;
              return (
                <button
                  key={`${an.key}-${idx}`}
                  type="button"
                  onClick={() => handleTapAnimal(idx)}
                  className={`flex flex-1 flex-col items-center gap-1.5 rounded-2xl border-2 p-2.5 transition active:scale-95 ${
                    isPicked || isBeforeHighlight
                      ? "scale-105 border-[#388660] bg-[#EBF7F0]"
                      : isFocus
                        ? "border-[#D96B43] bg-[#FFF5EE] ring-2 ring-[#D96B43]/30"
                        : "border-[#2B241E]/20 bg-[#FAF6EE] hover:border-[#2B241E]"
                  }`}
                >
                  {(solved || showOrderHint) && (
                    <span className="whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[11px] font-extrabold text-[#68594B]">
                      {challenge.kind === "pick_nth_right"
                        ? `右第 ${challenge.animals.length - idx}`
                        : `左第 ${idx + 1}`}
                    </span>
                  )}
                  <TokenIllustration iconKey={an.key} size={52} />
                  <span className="whitespace-nowrap text-xs font-extrabold text-[#2B241E]">
                    {an.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {challenge.kind === "pick_first_k" && !solved && (
          <div className="mt-5 flex justify-center">
            <button
              type="button"
              disabled={selectedSet.length === 0}
              onClick={handleCheckFirstK}
              className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-2.5 text-base font-extrabold text-white disabled:opacity-45"
            >
              <CheckCircle2 className="h-5 w-5" /> 点亮了 {selectedSet.length} 只，检查！
            </button>
          </div>
        )}

        {challenge.kind === "count_before" && !solved && (
          <div className="mx-auto mt-5 grid max-w-sm grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => handleAnswerBeforeCount(n)}
                className="flex h-13 items-center justify-center rounded-2xl border-2 border-[#2B241E] bg-[#FFFDF8] text-2xl font-extrabold hover:bg-[#F6D58E] active:scale-95"
              >
                {n}
              </button>
            ))}
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`animate-pop flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${
            solved ? "bg-[#EBF7F0] text-[#388660]" : "bg-[#FFF5EE] text-[#D96B43]"
          }`}
        >
          {solved && <Sparkles className="h-4 w-4 shrink-0" />}
          <span>{feedback}</span>
        </div>
      )}

      {solved && (
        <button
          type="button"
          onClick={() => {
            playTapPop();
            startFresh();
          }}
          className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-3 text-base font-extrabold text-white active:scale-95"
        >
          再来一排新动物 →
        </button>
      )}
    </div>
  );
}

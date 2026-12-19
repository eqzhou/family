import { CheckCircle2, Eye, Film, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playGentleNudge, playMarimbaStep, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";
import { CinemaSeatPanel } from "./CinemaSeatPanel";
import { createQueueChallenge, type QueueChallenge, type QueueLevel } from "./ordinalQueueUtils";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

export function OrdinalQueueLab({ childId, onStarEarned }: Props): ReactElement {
  const [subMode, setSubMode] = useState<"queue" | "cinema">("queue");
  const [level, setLevel] = useState<QueueLevel>(1);
  const [challenge, setChallenge] = useState<QueueChallenge>(() => createQueueChallenge(1));
  const [selectedSet, setSelectedSet] = useState<number[]>([]);
  const [showOrderHint, setShowOrderHint] = useState(false);
  const [wrongCount, setWrongCount] = useState(0);
  const [solved, setSolved] = useState(false);
  const [feedbackOk, setFeedbackOk] = useState(true);
  const [feedback, setFeedback] = useState("");

  const startFresh = useCallback((lvl: QueueLevel) => {
    const next = createQueueChallenge(lvl);
    setChallenge(next);
    setSelectedSet([]);
    setShowOrderHint(false);
    setWrongCount(0);
    setSolved(false);
    setFeedback("");
    void speakText(next.promptZh, "zh-CN");
  }, []);

  useEffect(() => {
    if (subMode === "queue") startFresh(level);
    return () => stopSpeaking();
  }, [subMode, level, startFresh]);

  const finishSuccess = (msg: string, detailNote: string) => {
    playSuccessChime();
    setSolved(true);
    setFeedbackOk(true);
    setFeedback(msg);
    onStarEarned();
    void speakText(msg, "zh-CN");
    apiClient.recordMathLabPracticeSafe(childId, { skillId: "ordinal_queue", correct: true, attemptNumber: wrongCount + 1, detailNote });
  };

  const recordMiss = (msg: string, detailNote: string) => {
    playGentleNudge();
    const nextWrong = wrongCount + 1;
    setWrongCount(nextWrong);
    setFeedbackOk(false);
    setFeedback(msg);
    void speakText(msg, "zh-CN");
    apiClient.recordMathLabPracticeSafe(childId, { skillId: "ordinal_queue", correct: false, attemptNumber: nextWrong, detailNote });
  };

  const handleTapAnimal = (idx: number) => {
    if (solved) return;
    if (challenge.kind === "count_before" || challenge.kind === "count_behind" || challenge.kind === "count_between") {
      playMarimbaStep(idx);
      return;
    }
    if (challenge.kind === "pick_first_k") {
      playMarimbaStep(idx);
      setSelectedSet((prev) => (prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx].sort((a, b) => a - b)));
      return;
    }
    if (idx === challenge.targetIdx) {
      setSelectedSet([idx]);
      finishSuccess(`找对啦！就是 ${challenge.animals[idx]?.name}！`, challenge.kind);
    } else {
      recordMiss("再按题目说的方向仔仔细细数一遍哦！", `miss_${challenge.kind}`);
    }
  };

  const handleCountAnswer = (ans: number) => {
    if (solved) return;
    if (ans === challenge.countK) {
      const msg =
        challenge.kind === "total_both_sides"
          ? `神机妙算！${challenge.leftRank} + ${challenge.rightRank} - 1 = ${ans} 只（主角自己不要重复算两次哦）！`
          : `数得超准！答案正好是 ${ans} 只！`;
      finishSuccess(msg, `${challenge.kind}_${ans}`);
    } else {
      const hint =
        challenge.kind === "total_both_sides"
          ? "记住小口诀：左右加起来，主角自己被数了 2 次，要减掉 1 哦！"
          : "不算主角自己，再仔细点一点数中间/前面/后面有几只！";
      recordMiss(hint, `miss_${challenge.kind}_${challenge.countK}`);
    }
  };

  const isCountKind =
    challenge.kind === "count_before" ||
    challenge.kind === "count_behind" ||
    challenge.kind === "count_between" ||
    challenge.kind === "total_both_sides";

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {([
          [1, "L1 左右与前几"],
          [2, "L2 后面/之间/邻居"],
          [3, "L3 两头求总数"],
        ] as const).map(([lvl, label]) => (
          <button
            key={lvl}
            type="button"
            onClick={() => { playTapPop(); setSubMode("queue"); setLevel(lvl); }}
            className={`rounded-full border-2 border-[#2B241E] px-3.5 py-1.5 text-xs font-extrabold ${
              subMode === "queue" && level === lvl ? "bg-[#F6D58E]" : "bg-[#FFFDF8]"
            }`}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => { playTapPop(); setSubMode("cinema"); setFeedback(""); }}
          className={`inline-flex items-center gap-1 rounded-full border-2 border-[#2B241E] px-3.5 py-1.5 text-xs font-extrabold ${
            subMode === "cinema" ? "bg-[#F6D58E]" : "bg-[#FFFDF8]"
          }`}
        >
          <Film className="h-3.5 w-3.5" /> 3×4 电影院找座
        </button>
      </div>

      {subMode === "cinema" ? (
        <CinemaSeatPanel childId={childId} onStarEarned={onStarEarned} onFeedback={(msg, ok) => { setFeedback(msg); setFeedbackOk(ok); }} />
      ) : (
        <div className="flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 sm:p-6">
          <div className="flex items-center justify-center gap-3">
            <p className="text-center text-base font-extrabold text-[#2B241E] sm:text-lg">{challenge.promptZh}</p>
            <button type="button" aria-label="再听一遍题目" onClick={() => void speakText(challenge.promptZh, "zh-CN")} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]">
              <Volume2 className="h-4 w-4" />
            </button>
          </div>

          {challenge.kind === "total_both_sides" ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl bg-[#FAF6EE] p-5">
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-extrabold">
                <span className="rounded-full bg-[#DDF2E5] px-3 py-1 text-[#225C3E]">← 左边数第 {challenge.leftRank}</span>
                <TokenIllustration iconKey={challenge.animals[0].key} size={64} />
                <span className="rounded-full bg-[#DCEAF7] px-3 py-1 text-[#204E7A]">右边数第 {challenge.rightRank} →</span>
              </div>
              {solved && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                  {Array.from({ length: challenge.countK }, (_, idx) => (
                    <span key={idx} className={`grid size-8 place-items-center rounded-full border-2 text-xs font-extrabold ${idx === (challenge.leftRank ?? 1) - 1 ? "border-[#D96B43] bg-[#FEF6E0] text-[#D96B43]" : "border-[#388660] bg-[#EBF7F0] text-[#225C3E]"}`}>
                      {idx + 1}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="w-full">
              <div className="mb-2 flex items-center justify-between text-xs font-extrabold">
                <span className="rounded-full bg-[#DDF2E5] px-2.5 py-0.5 text-[#225C3E]">← 左</span>
                <button type="button" onClick={() => setShowOrderHint((v) => !v)} className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/20 bg-[#FAF6EE] px-2.5 py-0.5 text-[11px] text-[#68594B]">
                  <Eye className="h-3 w-3" /> {showOrderHint ? "隐藏序号" : "序号提示"}
                </button>
                <span className="rounded-full bg-[#DCEAF7] px-2.5 py-0.5 text-[#204E7A]">右 →</span>
              </div>
              <div className="overflow-x-auto pb-1">
                <div className="flex min-w-[480px] gap-2">
                  {challenge.animals.map((an, idx) => {
                    const isPicked = selectedSet.includes(idx);
                    const isFocus =
                      (challenge.kind === "count_before" || challenge.kind === "count_behind") && idx === challenge.targetIdx
                      || (challenge.kind === "count_between" && (idx === challenge.targetIdx || idx === challenge.secondIdx))
                      || (challenge.kind === "pick_neighbor_right" && idx === challenge.secondIdx);
                    const isBetweenLit = solved && challenge.kind === "count_between" && idx > challenge.targetIdx && idx < (challenge.secondIdx ?? -1);
                    return (
                      <button
                        key={`${an.key}-${idx}`}
                        type="button"
                        onClick={() => handleTapAnimal(idx)}
                        className={`flex flex-1 flex-col items-center gap-1 rounded-2xl border-2 p-2 transition ${
                          isPicked || isBetweenLit
                            ? "scale-105 border-[#388660] bg-[#EBF7F0]"
                            : isFocus
                              ? "border-[#D96B43] bg-[#FFF5EE] ring-2 ring-[#D96B43]/30"
                              : "border-[#2B241E]/20 bg-[#FAF6EE]"
                        }`}
                      >
                        {(solved || showOrderHint) && <span className="rounded-full bg-white px-1.5 text-[10px] font-extrabold text-[#68594B]">{challenge.kind === "pick_nth_right" ? `右${challenge.animals.length - idx}` : `左${idx + 1}`}</span>}
                        <TokenIllustration iconKey={an.key} size={46} />
                        <span className="whitespace-nowrap text-[11px] font-extrabold text-[#2B241E]">{an.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {challenge.kind === "pick_first_k" && !solved && (
            <button
              type="button"
              disabled={selectedSet.length === 0}
              onClick={() => {
                const expected = Array.from({ length: challenge.countK }, (_, i) => i);
                if (selectedSet.length === expected.length && expected.every((v, i) => selectedSet[i] === v)) {
                  finishSuccess(`完全分清楚啦！前 ${challenge.countK} 只全部点亮！`, `first_${challenge.countK}`);
                } else {
                  recordMiss(`要从最左边第 1 只连续点亮前 ${challenge.countK} 只哦！`, `miss_first_${challenge.countK}`);
                }
              }}
              className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#388660] px-6 py-2.5 text-sm font-extrabold text-white disabled:opacity-45"
            >
              <CheckCircle2 className="h-4 w-4" /> 点亮了 {selectedSet.length} 只，检查！
            </button>
          )}

          {isCountKind && !solved && (
            <div className="grid w-full max-w-sm grid-cols-4 gap-2 sm:grid-cols-6">
              {(challenge.kind === "total_both_sides" ? [3, 4, 5, 6, 7, 8, 9] : [1, 2, 3, 4, 5]).map((n) => (
                <button key={n} type="button" onClick={() => handleCountAnswer(n)} className="flex h-12 items-center justify-center rounded-2xl border-2 border-[#2B241E] bg-[#FFFDF8] text-xl font-extrabold hover:bg-[#F6D58E]">
                  {n}
                </button>
              ))}
            </div>
          )}

          {solved && (
            <button type="button" onClick={() => { playTapPop(); startFresh(level); }} className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-2.5 text-base font-extrabold text-white">
              再来一题 →
            </button>
          )}
        </div>
      )}

      {feedback && (
        <div className={`animate-pop flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${feedbackOk ? "bg-[#EBF7F0] text-[#388660]" : "bg-[#FFF5EE] text-[#D96B43]"}`}>
          {feedbackOk && <Sparkles className="h-4 w-4 shrink-0" />}
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
}

import { Handshake, Sparkles, Store, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playFanfare, playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import type { MathProblem } from "../../types/api";
import { InlineRetryCard } from "../InlineRetryCard";
import { TokenIllustration } from "../SvgIcons";
import { FlashRoundSummaryCard } from "./FlashRoundSummaryCard";
import {
  FLASH_ROUND_SIZE,
  type FlashRoundItem,
  isFlashRoundComplete,
  recordFlashSolved,
  summarizeFlashRound,
} from "./flashRoundProgress";
import { LabRoundBanner } from "./labRoundBanner";
import { MiniShopPanel } from "./MiniShopPanel";

interface Props {
  childId: string;
  onStarEarned: () => void;
  onRestBack?: () => void;
}

type SubMode = "compare" | "shop";
const COMPARE_KINDS = ["more", "fewer", "add_to_equal", "move_to_equal"] as const;

export function CompareAndShopLab({ childId, onStarEarned, onRestBack }: Props): ReactElement {
  const [subMode, setSubMode] = useState<SubMode>("compare");
  const [difficulty, setDifficulty] = useState<1 | 2>(1);
  const [problem, setProblem] = useState<MathProblem | null>(null);
  const [paired, setPaired] = useState(false);
  const [solved, setSolved] = useState(false);
  const [wrongCount, setWrongCount] = useState(0);
  const [wrongAns, setWrongAns] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [loadError, setLoadError] = useState("");
  const [roundItems, setRoundItems] = useState<FlashRoundItem[]>([]);
  const [completedRounds, setCompletedRounds] = useState(0);
  const [showSummary, setShowSummary] = useState(false);
  const reqSeqRef = useRef(0);
  const compareIdxRef = useRef(0);
  const lastAnswerByModeRef = useRef<Record<SubMode, string>>({ compare: "", shop: "" });

  const loadChallenge = useCallback(
    (mode: SubMode, diff: 1 | 2) => {
      const seq = reqSeqRef.current + 1;
      reqSeqRef.current = seq;
      stopSpeaking();
      setProblem(null);
      setLoadError("");
      setSolved(false);
      setWrongCount(0);
      setPaired(false);
      setWrongAns(null);
      setFeedback("");
      const labKey = mode === "compare" ? "compare_diff" : "mini_shop";
      const compareKind =
        mode === "compare" ? COMPARE_KINDS[compareIdxRef.current++ % COMPARE_KINDS.length] : undefined;
      apiClient
        .getMathLabChallenge(childId, labKey, diff, {
          excludeAnswer: lastAnswerByModeRef.current[mode] || undefined,
          compareKind,
        })
        .then((prob) => {
          if (reqSeqRef.current !== seq) return;
          lastAnswerByModeRef.current[mode] = prob.expected_answer;
          setProblem(prob);
          void speakText(prob.prompt_zh, "zh-CN");
        })
        .catch((err: unknown) => {
          if (reqSeqRef.current === seq) {
            setLoadError(err instanceof Error ? err.message : "场景加载失败，请重试");
          }
        });
    },
    [childId],
  );

  useEffect(() => {
    setRoundItems([]);
    setShowSummary(false);
    loadChallenge(subMode, difficulty);
    return () => {
      reqSeqRef.current += 1;
      stopSpeaking();
    };
  }, [subMode, difficulty, loadChallenge]);

  const handleRoundNext = () => {
    if (isFlashRoundComplete(roundItems)) {
      playFanfare();
      setShowSummary(true);
    } else {
      playTapPop();
      loadChallenge(subMode, difficulty);
    }
  };

  const handleComparePick = (ansNum: number) => {
    if (!problem || solved) return;
    const expected = Number(problem.expected_answer);
    const attemptNumber = wrongCount + 1;
    if (ansNum === expected) {
      playSuccessChime();
      setSolved(true);
      setPaired(true);
      setWrongAns(null);
      const spec = problem.visual_spec;
      const msg =
        spec.compare_question_kind === "move_to_equal"
          ? `移多补少太聪明啦！移过去 ${expected} 个，两排就一样多啦！`
          : `眼神太准啦！${spec.left_count} 和 ${spec.right_count} 相差 ${expected} 个！`;
      setFeedback(msg);
      setRoundItems((prev) =>
        recordFlashSolved(prev, {
          problemId: problem.problem_id,
          answer: String(expected),
          iconKey: spec.icon_key,
          firstTry: wrongCount === 0,
        }),
      );
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "compare_diff",
        correct: true,
        attemptNumber,
        detailNote: `${spec.compare_question_kind ?? "more"}:${spec.left_count}-${spec.right_count}=${expected}`,
      });
    } else {
      playGentleNudge();
      setWrongCount((c) => c + 1);
      setWrongAns(String(ansNum));
      const hint =
        problem.visual_spec.compare_question_kind === "move_to_equal"
          ? "移多补少记住小诀窍：只移多出来的【一半】过去哦！"
          : "先点‘手拉手配对’，遮住配成对的，只数多出来或空着的格子！";
      setFeedback(hint);
      void speakText(hint, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "compare_diff",
        correct: false,
        attemptNumber,
      });
    }
  };

  if (showSummary) {
    return (
      <FlashRoundSummaryCard
        summary={summarizeFlashRound(roundItems, completedRounds + 1)}
        difficultyLabel={subMode === "compare" ? "比多少配对" : "绘本小商店"}
        metricLabel="一次答对"
        onRestBack={onRestBack}
        onNextRound={() => {
          setCompletedRounds((c) => c + 1);
          setRoundItems([]);
          setShowSummary(false);
          loadChallenge(subMode, difficulty);
        }}
      />
    );
  }

  const spec = problem?.visual_spec;
  const roundDone = isFlashRoundComplete(roundItems);
  const flipRows = Boolean(spec?.compare_flip_rows);
  const roundNextLabel = roundDone ? `完成本轮 ${FLASH_ROUND_SIZE} 题 · 看小结 →` : "下一位小顾客 →";

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" onClick={() => setSubMode("compare")} className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] px-4 py-1.5 text-xs font-extrabold sm:text-sm ${subMode === "compare" ? "bg-[#F6D58E]" : "bg-[#FFFDF8]"}`}>
          <Handshake className="h-4 w-4" /> 四式比多少
        </button>
        <button type="button" onClick={() => setSubMode("shop")} className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] px-4 py-1.5 text-xs font-extrabold sm:text-sm ${subMode === "shop" ? "bg-[#F6D58E]" : "bg-[#FFFDF8]"}`}>
          <Store className="h-4 w-4" /> 绘本小商店（1/2/5/10元）
        </button>
        <button type="button" onClick={() => setDifficulty((d) => (d === 1 ? 2 : 1))} className="rounded-full border border-[#2B241E]/30 bg-[#FAF6EE] px-3.5 py-1.5 text-xs font-extrabold text-[#68594B]">
          {difficulty === 1 ? "难度：10 以内（切换）" : "难度：20 以内 / 20元找零"}
        </button>
      </div>

      <LabRoundBanner completedCount={roundItems.length} solved={solved} completedRounds={completedRounds} />

      {loadError ? (
        <InlineRetryCard message={loadError} onRetry={() => loadChallenge(subMode, difficulty)} />
      ) : !problem || !spec || (subMode === "shop" && spec.kind !== "mini_shop") || (subMode === "compare" && spec.kind !== "compare_diff") ? (
        <p className="py-10 font-bold text-[#68594B]">正在布置场景...</p>
      ) : subMode === "shop" ? (
        <MiniShopPanel
          childId={childId}
          problem={problem}
          difficulty={difficulty}
          solved={solved}
          roundNextLabel={roundNextLabel}
          onSolved={(msg, firstTry) => {
            setSolved(true);
            setFeedback(msg);
            setRoundItems((prev) =>
              recordFlashSolved(prev, {
                problemId: problem.problem_id,
                answer: problem.expected_answer,
                iconKey: spec.icon_key,
                firstTry,
              }),
            );
            onStarEarned();
          }}
          onFeedback={setFeedback}
          onNext={handleRoundNext}
        />
      ) : (
        <div className="flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 sm:p-6">
          <div className="flex items-center justify-center gap-3">
            <p className="text-center text-base font-extrabold text-[#2B241E] sm:text-lg">{problem.prompt_zh}</p>
            <button type="button" aria-label="再听一遍题目" onClick={() => void speakText(problem.prompt_zh, "zh-CN")} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]">
              <Volume2 className="h-5 w-5" />
            </button>
          </div>

          <div className="w-full overflow-x-auto">
            <div className="mx-auto flex w-fit gap-2 rounded-2xl bg-[#FAF6EE] p-4">
              {Array.from({ length: spec.left_count }, (_, idx) => {
                const isSurplus = idx >= spec.right_count;
                const longCell = (
                  <div className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 sm:h-13 sm:w-13 ${paired && isSurplus ? "scale-105 border-[#D96B43] bg-[#FEF6E0]" : "border-[#2B241E]/15 bg-white"}`}>
                    <TokenIllustration iconKey={spec.icon_key} size={34} />
                  </div>
                );
                const shortCell = (
                  <div className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 sm:h-13 sm:w-13 ${!isSurplus ? "border-[#2B241E]/15 bg-white" : "border-dashed border-[#2B241E]/20 bg-transparent"}`}>
                    {!isSurplus && <TokenIllustration iconKey={spec.secondary_icon_key || "star_blue"} size={32} />}
                  </div>
                );
                return (
                  <div key={idx} className="flex flex-col items-center gap-1">
                    {flipRows ? shortCell : longCell}
                    <div className="flex h-5 items-center justify-center">
                      {paired && !isSurplus && <div className="h-5 w-0.5 border-l-2 border-dashed border-[#388660]" />}
                      {paired && isSurplus && <span className="text-[10px] font-extrabold text-[#D96B43]">多</span>}
                    </div>
                    {flipRows ? longCell : shortCell}
                  </div>
                );
              })}
            </div>
          </div>

          <button type="button" onClick={() => { playTapPop(); setPaired((v) => !v); }} className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-5 py-2 text-sm font-extrabold">
            <Handshake className="h-4 w-4" />
            {paired ? "收起配对虚线" : "点我手拉手对齐配对！"}
          </button>

          <div className={`grid w-full max-w-sm gap-2 ${difficulty === 2 ? "grid-cols-4 sm:grid-cols-7" : "grid-cols-5"}`}>
            {Array.from({ length: Math.max(difficulty === 2 ? 7 : 5, Number(problem.expected_answer)) }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                disabled={solved}
                onClick={() => handleComparePick(n)}
                className={`flex h-12 items-center justify-center rounded-2xl border-2 border-[#2B241E] text-xl font-extrabold transition ${
                  solved && Number(problem.expected_answer) === n
                    ? "scale-105 bg-[#388660] text-white"
                    : wrongAns === String(n)
                      ? "animate-shake border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]"
                      : "bg-[#FFFDF8] hover:bg-[#F6D58E]"
                }`}
              >
                {n}
              </button>
            ))}
          </div>

          {solved && (
            <button type="button" onClick={handleRoundNext} className="rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-2.5 text-base font-extrabold text-white">
              {roundDone ? `完成本轮 ${FLASH_ROUND_SIZE} 题 · 看小结 →` : "再来一题比多少 →"}
            </button>
          )}
        </div>
      )}

      {feedback && (
        <div className={`flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${solved ? "bg-[#EBF7F0] text-[#388660]" : "bg-[#FFF5EE] text-[#D96B43]"}`}>
          {solved && <Sparkles className="h-4 w-4 shrink-0" />}
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
}

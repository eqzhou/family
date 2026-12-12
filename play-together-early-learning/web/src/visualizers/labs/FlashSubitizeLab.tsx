import { Check, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playFanfare, playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import type { MathProblem } from "../../types/api";
import { FlashCardStage } from "./FlashCardStage";
import { FlashRoundSummaryCard } from "./FlashRoundSummaryCard";
import {
  FLASH_ROUND_DONE_VOICE_ZH,
  FLASH_ROUND_SIZE,
  type FlashRoundItem,
  flashQuestionNumber,
  isFirstLook,
  isFlashRoundComplete,
  recordFlashSolved,
  summarizeFlashRound,
} from "./flashRoundProgress";

interface Props {
  childId: string;
  onStarEarned: () => void;
  onRestBack?: () => void;
}

export function FlashSubitizeLab({ childId, onStarEarned, onRestBack }: Props): ReactElement {
  const [difficulty, setDifficulty] = useState<1 | 2>(1);
  const [problem, setProblem] = useState<MathProblem | null>(null);
  const [visible, setVisible] = useState(true);
  const [solved, setSolved] = useState(false);
  const [replayed, setReplayed] = useState(false);
  const [wrongCount, setWrongCount] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [loadError, setLoadError] = useState("");
  const [wrongAns, setWrongAns] = useState<string | null>(null);
  const [flashNonce, setFlashNonce] = useState(0);
  const [roundItems, setRoundItems] = useState<FlashRoundItem[]>([]);
  const [completedRounds, setCompletedRounds] = useState(0);
  const [showSummary, setShowSummary] = useState(false);
  const reqSeqRef = useRef(0);
  const lastShownRef = useRef<{ answer: string; iconKey: string } | null>(null);

  const loadNext = useCallback(
    (diff: 1 | 2) => {
      const seq = reqSeqRef.current + 1;
      reqSeqRef.current = seq;
      stopSpeaking();
      setProblem(null);
      setLoadError("");
      setSolved(false);
      setWrongCount(0);
      setReplayed(false);
      setWrongAns(null);
      setFeedback("");
      setVisible(true);
      const last = lastShownRef.current;
      apiClient
        .getMathLabChallenge(childId, "flash", diff, {
          excludeAnswer: last?.answer,
          excludeIcon: last?.iconKey,
        })
        .then((prob) => {
          if (reqSeqRef.current !== seq) return;
          lastShownRef.current = {
            answer: prob.expected_answer,
            iconKey: prob.visual_spec.icon_key,
          };
          setProblem(prob);
          setFlashNonce((n) => n + 1);
          void speakText("小眼睛看清楚，准备闪现啦！", "zh-CN");
        })
        .catch((err: unknown) => {
          if (reqSeqRef.current === seq) {
            setLoadError(err instanceof Error ? err.message : "快闪卡牌加载失败，请重试");
          }
        });
    },
    [childId],
  );

  useEffect(() => {
    setRoundItems([]);
    setShowSummary(false);
    loadNext(difficulty);
    return () => {
      reqSeqRef.current += 1;
      stopSpeaking();
    };
  }, [difficulty, loadNext]);

  const flashMs = difficulty === 1 ? 2300 : 1850;
  const keepOpenForScaffold = wrongCount >= 2;

  useEffect(() => {
    if (!problem || solved || !visible || keepOpenForScaffold || showSummary) return;
    const timer = window.setTimeout(() => setVisible(false), flashMs);
    return () => window.clearTimeout(timer);
  }, [problem, solved, visible, flashNonce, flashMs, keepOpenForScaffold, showSummary]);

  const handleFlashAgain = () => {
    playTapPop();
    setVisible(true);
    setReplayed(true);
    setWrongAns(null);
    setFlashNonce((n) => n + 1);
  };

  const handlePickNumber = (num: number) => {
    if (!problem || solved) return;
    const ans = String(num);
    const expected = problem.expected_answer;
    if (ans === expected) {
      playSuccessChime();
      setSolved(true);
      setVisible(true);
      setWrongAns(null);
      const spec = problem.visual_spec;
      const gA = spec.flash_group_a ?? 0;
      const gB = spec.flash_group_b ?? 0;
      const isDice = spec.flash_layout === "dice" && spec.primary_count <= 6;
      const firstTry = isFirstLook(wrongCount, replayed);
      const explain = isDice
        ? `骰子点阵上正好有 ${expected} 个！`
        : `${gA} 个和 ${gB} 个合起来，正好是 ${expected} 个！`;
      setFeedback(explain);
      setRoundItems((prev) =>
        recordFlashSolved(prev, {
          problemId: problem.problem_id,
          answer: expected,
          iconKey: spec.icon_key,
          firstTry,
        }),
      );
      onStarEarned();
      void speakText(explain, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "flash_subitize",
        correct: true,
        detailNote: isDice ? `dice=${expected}` : `${gA}+${gB}=${expected}`,
      });
    } else {
      playGentleNudge();
      const nextWrong = wrongCount + 1;
      setWrongCount(nextWrong);
      setWrongAns(ans);
      setVisible(true);
      setFlashNonce((n) => n + 1);
      const isDice = problem.visual_spec.flash_layout === "dice" && problem.visual_spec.primary_count <= 6;
      const nudge =
        nextWrong >= 2
          ? "这次让图案一直亮着，我们慢慢点一点，数清楚。"
          : isDice
            ? "差点就对啦！再闪一次给你看，记住骰子点阵的样子！"
            : "差点就对啦！再闪一次给你看，试着分成两小堆一眼认出来！";
      setFeedback(nudge);
      void speakText(nudge, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "flash_subitize", correct: false });
    }
  };

  const roundDone = isFlashRoundComplete(roundItems);
  const diffLabel = difficulty === 1 ? "1–6 启蒙快闪" : "5–10 群组进阶";

  if (showSummary) {
    return (
      <FlashRoundSummaryCard
        summary={summarizeFlashRound(roundItems, completedRounds + 1)}
        difficultyLabel={diffLabel}
        onRestBack={onRestBack}
        onNextRound={() => {
          setCompletedRounds((c) => c + 1);
          setRoundItems([]);
          setShowSummary(false);
          loadNext(difficulty);
        }}
      />
    );
  }

  const questionNumber = flashQuestionNumber(roundItems.length, solved);
  const firstKey = difficulty === 1 ? 1 : 5;
  const remainingInRound = Math.max(0, FLASH_ROUND_SIZE - roundItems.length);

  return (
    <div className="flex flex-col items-center gap-4 sm:gap-5">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {([
          [1, "1–6 启蒙快闪"],
          [2, "5–10 群组进阶"],
        ] as const).map(([level, label]) => (
          <button
            key={level}
            aria-pressed={difficulty === level}
            type="button"
            onClick={() => {
              playTapPop();
              setDifficulty(level);
            }}
            className={`min-h-11 rounded-full border-2 border-[#2B241E] px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
              difficulty === level ? "bg-[#F6D58E]" : "bg-[#FFFDF8]"
            }`}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          aria-label="听玩法"
          onClick={() => void speakText("睁大眼睛看清楚，刚才一闪而过有几个图案？", "zh-CN")}
          className="inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#2B241E] bg-[#FEF6E0] px-3.5 py-1.5 text-xs font-extrabold"
        >
          <Volume2 className="h-4 w-4 text-[#D96B43]" /> 听玩法
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs font-bold text-[#68594B]">
        <span>
          {roundDone
            ? `本轮 ${FLASH_ROUND_SIZE}/${FLASH_ROUND_SIZE} 题完成！`
            : `本轮第 ${questionNumber} / ${FLASH_ROUND_SIZE} 题`}
        </span>
        <ol aria-label="本轮 5 题进度" className="flex items-center gap-1.5">
          {Array.from({ length: FLASH_ROUND_SIZE }, (_, i) => {
            const done = i < roundItems.length;
            const current = !roundDone && i + 1 === questionNumber;
            return (
              <li
                key={i}
                aria-current={current ? "step" : undefined}
                className={`grid size-6 place-items-center rounded-full text-[11px] font-extrabold ${
                  done
                    ? "bg-[#388660] text-white"
                    : current
                      ? "bg-[#F6D58E] text-[#2B241E] ring-2 ring-[#68594B]/50"
                      : "bg-[#F3EAD8] text-[#68594B]"
                }`}
              >
                {done ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </li>
            );
          })}
        </ol>
        {completedRounds > 0 && (
          <span className="rounded-full bg-[#DDF2E5] px-2.5 py-0.5 text-[11px] font-extrabold text-[#225C3E]">
            已练 {completedRounds} 轮
          </span>
        )}
      </div>

      <FlashCardStage
        problem={problem}
        loadError={loadError}
        visible={visible}
        solved={solved}
        keepOpenForScaffold={keepOpenForScaffold}
        flashNonce={flashNonce}
        flashMs={flashMs}
        onRetryLoad={() => loadNext(difficulty)}
        onFlashAgain={handleFlashAgain}
      />

      {feedback && (
        <div
          className={`animate-pop flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold sm:text-base ${
            solved ? "bg-[#EBF7F0] text-[#388660]" : "bg-[#FFF5EE] text-[#D96B43]"
          }`}
        >
          {solved && <Sparkles className="h-4 w-4 shrink-0" />}
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid w-full max-w-md grid-cols-3 gap-2.5">
        {Array.from({ length: 6 }, (_, i) => i + firstKey).map((num) => {
          const val = String(num);
          const isRight = solved && problem?.expected_answer === val;
          const isWrong = wrongAns === val;
          return (
            <button
              key={num}
              type="button"
              disabled={solved || !problem || Boolean(loadError)}
              onClick={() => handlePickNumber(num)}
              className={`flex h-15 items-center justify-center rounded-2xl border-2 border-[#2B241E] text-2xl font-extrabold shadow-xs transition active:scale-95 disabled:opacity-45 ${
                isRight
                  ? "scale-105 bg-[#388660] text-white"
                  : isWrong
                    ? "animate-shake border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]"
                    : "bg-[#FFFDF8] text-[#2B241E] hover:bg-[#F6D58E]"
              }`}
            >
              {num}
            </button>
          );
        })}
      </div>

      {solved && (
        <button
          type="button"
          onClick={() => {
            if (roundDone) {
              playFanfare();
              setShowSummary(true);
              void speakText(FLASH_ROUND_DONE_VOICE_ZH, "zh-CN", { style: "story_zh" });
            } else {
              playTapPop();
              loadNext(difficulty);
            }
          }}
          className={`animate-pop rounded-full border-2 border-[#2B241E] px-8 py-3.5 text-base font-extrabold shadow-sm transition hover:scale-105 active:scale-95 ${
            roundDone ? "bg-[#F6D58E] text-[#2B241E]" : "bg-[#388660] text-white"
          }`}
        >
          {roundDone
            ? `完成本轮 ${FLASH_ROUND_SIZE} 题 · 看看小结 →`
            : `下一题快闪（本轮还差 ${remainingInRound} 题）→`}
        </button>
      )}
    </div>
  );
}

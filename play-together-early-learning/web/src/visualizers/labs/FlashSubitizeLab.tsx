import { Eye, Sparkles, Volume2, Zap } from "lucide-react";
import { type CSSProperties, type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import type { MathProblem } from "../../types/api";
import { InlineRetryCard } from "../InlineRetryCard";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

const DICE_POSITIONS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const SCATTER_SLOTS: Array<[number, number]> = [
  [18, 22],
  [50, 18],
  [82, 24],
  [30, 46],
  [68, 44],
  [16, 70],
  [48, 72],
  [80, 70],
  [34, 82],
  [66, 82],
];

export function FlashSubitizeLab({ childId, onStarEarned }: Props): ReactElement {
  const [difficulty, setDifficulty] = useState<1 | 2>(1);
  const [problem, setProblem] = useState<MathProblem | null>(null);
  const [visible, setVisible] = useState(true);
  const [solved, setSolved] = useState(false);
  const [wrongCount, setWrongCount] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [loadError, setLoadError] = useState("");
  const [wrongAns, setWrongAns] = useState<string | null>(null);
  const [flashNonce, setFlashNonce] = useState(0);
  const reqSeqRef = useRef(0);

  const loadNext = useCallback(
    (diff: 1 | 2) => {
      const seq = reqSeqRef.current + 1;
      reqSeqRef.current = seq;
      stopSpeaking();
      setProblem(null);
      setLoadError("");
      setSolved(false);
      setWrongCount(0);
      setWrongAns(null);
      setFeedback("");
      setVisible(true);
      apiClient
        .getMathLabChallenge(childId, "flash", diff)
        .then((prob) => {
          if (reqSeqRef.current !== seq) return;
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
    loadNext(difficulty);
    return () => {
      reqSeqRef.current += 1;
      stopSpeaking();
    };
  }, [difficulty, loadNext]);

  const flashMs = difficulty === 1 ? 2300 : 1850;
  const keepOpenForScaffold = wrongCount >= 2;

  useEffect(() => {
    if (!problem || solved || !visible || keepOpenForScaffold) return;
    const timer = window.setTimeout(() => setVisible(false), flashMs);
    return () => window.clearTimeout(timer);
  }, [problem, solved, visible, flashNonce, flashMs, keepOpenForScaffold]);

  const handleFlashAgain = () => {
    playTapPop();
    setVisible(true);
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
      const explain = isDice
        ? `火眼金睛！一眼认出骰子点阵，正好是 ${expected} 个！`
        : gA > 0 && gB > 0
          ? `火眼金睛！你看：${gA} 个和 ${gB} 个合起来，正好是 ${expected} 个！`
          : `一眼就看出来啦！一共有 ${expected} 个！`;
      setFeedback(explain);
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
          ? isDice
            ? "这次让骰子点阵一直亮着，我们慢慢点一点数清楚！"
            : "这次让卡牌一直亮着，我们把左右两小堆合在一起慢慢数数看！"
          : isDice
            ? "差点就对啦！再闪一次给你看，记住骰子点阵的样子！"
            : "差点就对啦！再闪一次给你看，试着分成两小堆一眼认出来！";
      setFeedback(nudge);
      void speakText(nudge, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "flash_subitize",
        correct: false,
      });
    }
  };

  const spec = problem?.visual_spec;
  const total = spec?.primary_count ?? 0;
  const groupA = spec?.flash_group_a ?? Math.ceil(total / 2);
  const groupB = Math.max(0, total - groupA);
  const layout = spec?.flash_layout ?? "split_groups";
  const iconKey = spec?.icon_key ?? "strawberry";
  const maxKey = difficulty === 1 ? 6 : 10;

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setDifficulty(1);
          }}
          className={`rounded-full border-2 border-[#2B241E] px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            difficulty === 1 ? "bg-[#F6D58E]" : "bg-[#FFFDF8]"
          }`}
        >
          1–6 启蒙快闪
        </button>
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setDifficulty(2);
          }}
          className={`rounded-full border-2 border-[#2B241E] px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            difficulty === 2 ? "bg-[#F6D58E]" : "bg-[#FFFDF8]"
          }`}
        >
          5–10 群组进阶
        </button>
        <button
          type="button"
          aria-label="听题目"
          onClick={() => void speakText("睁大眼睛看清楚，刚才一闪而过有几个图案？", "zh-CN")}
          className="inline-flex items-center gap-1 rounded-full border-2 border-[#2B241E] bg-[#FEF6E0] px-3.5 py-1.5 text-xs font-extrabold"
        >
          <Volume2 className="h-4 w-4 text-[#D96B43]" /> 听玩法
        </button>
      </div>

      <div className="relative flex min-h-[230px] w-full max-w-lg flex-col items-center justify-center overflow-hidden rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-6 shadow-sm">
        {loadError ? (
          <InlineRetryCard message={loadError} onRetry={() => loadNext(difficulty)} />
        ) : !problem ? (
          <p className="font-bold text-[#68594B]">正在准备快闪卡牌...</p>
        ) : visible ? (
          <>
            {layout === "dice" && total <= 6 ? (
              <div className="grid h-44 w-44 grid-cols-3 grid-rows-3 place-items-center rounded-3xl border-2 border-[#2B241E]/25 bg-[#FAF6EE] p-3">
                {Array.from({ length: 9 }, (_, i) => (
                  <div key={i} className="flex items-center justify-center">
                    {(DICE_POSITIONS[total] ?? []).includes(i) && (
                      <TokenIllustration iconKey={iconKey} size={42} />
                    )}
                  </div>
                ))}
              </div>
            ) : layout === "scattered" ? (
              <div className="relative h-48 w-full max-w-sm rounded-2xl bg-[#FAF6EE]/80">
                {SCATTER_SLOTS.slice(0, total).map(([x, y], idx) => (
                  <div
                    key={idx}
                    className="absolute -translate-x-1/2 -translate-y-1/2"
                    style={{ left: `${x}%`, top: `${y}%` }}
                  >
                    <TokenIllustration iconKey={idx < groupA ? iconKey : "star_blue"} size={42} />
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-5">
                <div
                  className={`flex max-w-[175px] flex-wrap items-center justify-center gap-2 rounded-2xl border-2 p-3 ${
                    solved
                      ? "border-[#388660] bg-[#EBF7F0]"
                      : "border-dashed border-[#D96B43]/35 bg-[#FFF9EB]"
                  }`}
                >
                  {Array.from({ length: groupA }, (_, idx) => (
                    <TokenIllustration key={`a-${idx}`} iconKey={iconKey} size={44} />
                  ))}
                  {solved && (
                    <span className="w-full text-center text-xs font-extrabold text-[#388660]">
                      左边 {groupA} 个
                    </span>
                  )}
                </div>
                {groupB > 0 && (
                  <div
                    className={`flex max-w-[175px] flex-wrap items-center justify-center gap-2 rounded-2xl border-2 p-3 ${
                      solved
                        ? "border-[#2F72B0] bg-[#EBF3FA]"
                        : "border-dashed border-[#2F72B0]/35 bg-[#F4F9FE]"
                    }`}
                  >
                    {Array.from({ length: groupB }, (_, idx) => (
                      <TokenIllustration key={`b-${idx}`} iconKey="star_blue" size={44} />
                    ))}
                    {solved && (
                      <span className="w-full text-center text-xs font-extrabold text-[#2F72B0]">
                        右边 {groupB} 个
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {!solved && !keepOpenForScaffold && (
              <div className="absolute inset-x-0 bottom-0 h-2 bg-[#F3EAD8]">
                <div
                  key={`bar-${flashNonce}`}
                  style={{ "--flash-dur": `${flashMs}ms` } as CSSProperties}
                  className="animate-shrink-timer h-full w-full bg-[#D96B43]"
                />
              </div>
            )}
          </>
        ) : (
          <div className="animate-pop flex flex-col items-center gap-3 text-center">
            <Zap className="h-10 w-10 text-[#D89216]" />
            <p className="text-xl font-extrabold text-[#2B241E]">刚才一闪而过有几个？</p>
            <button
              type="button"
              onClick={handleFlashAgain}
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-5 py-2.5 text-sm font-extrabold text-[#2B241E] active:scale-95"
            >
              <Eye className="h-4 w-4" /> 再闪一次看看
            </button>
          </div>
        )}
      </div>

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

      <div className="grid w-full max-w-md grid-cols-5 gap-2.5">
        {Array.from({ length: maxKey }, (_, i) => i + 1).map((num) => {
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
            playTapPop();
            loadNext(difficulty);
          }}
          className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#388660] px-8 py-3.5 text-base font-extrabold text-white shadow-sm transition hover:scale-105 active:scale-95"
        >
          再来一题快闪 →
        </button>
      )}
    </div>
  );
}

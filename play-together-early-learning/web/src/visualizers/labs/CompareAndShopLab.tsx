import { Handshake, Sparkles, Store, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import type { MathProblem } from "../../types/api";
import { InlineRetryCard } from "../InlineRetryCard";
import { TokenIllustration } from "../SvgIcons";
import { MiniShopPanel } from "./MiniShopPanel";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

type SubMode = "compare" | "shop";

export function CompareAndShopLab({ childId, onStarEarned }: Props): ReactElement {
  const [subMode, setSubMode] = useState<SubMode>("compare");
  const [difficulty, setDifficulty] = useState<1 | 2>(1);
  const [problem, setProblem] = useState<MathProblem | null>(null);
  const [paired, setPaired] = useState(false);
  const [solved, setSolved] = useState(false);
  const [wrongAns, setWrongAns] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [loadError, setLoadError] = useState("");
  const reqSeqRef = useRef(0);

  const loadChallenge = useCallback(
    (mode: SubMode, diff: 1 | 2) => {
      const seq = reqSeqRef.current + 1;
      reqSeqRef.current = seq;
      stopSpeaking();
      setProblem(null);
      setLoadError("");
      setSolved(false);
      setPaired(false);
      setWrongAns(null);
      setFeedback("");
      const labKey = mode === "compare" ? "compare_diff" : "mini_shop";
      apiClient
        .getMathLabChallenge(childId, labKey, diff)
        .then((prob) => {
          if (reqSeqRef.current !== seq) return;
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
    loadChallenge(subMode, difficulty);
    return () => {
      reqSeqRef.current += 1;
      stopSpeaking();
    };
  }, [subMode, difficulty, loadChallenge]);

  const handleComparePick = (ansNum: number) => {
    if (!problem || solved) return;
    const expected = Number(problem.expected_answer);
    if (ansNum === expected) {
      playSuccessChime();
      setSolved(true);
      setPaired(true);
      setWrongAns(null);
      const top = problem.visual_spec.left_count;
      const bottom = problem.visual_spec.right_count;
      const msg = `眼神太准啦！${top} 和 ${bottom} 手拉手配对后，多出 ${expected} 个（给下面再添 ${expected} 个就一样多啦）！`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "compare_diff",
        correct: true,
        detailNote: `${top}-${bottom}=${expected}`,
      });
    } else {
      playGentleNudge();
      setWrongAns(String(ansNum));
      const hint = "先点‘手拉手配对’，把前面配成对的遮住，只数右边孤单站着的多余图案哦！";
      setFeedback(hint);
      void speakText(hint, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "compare_diff",
        correct: false,
      });
    }
  };

  const spec = problem?.visual_spec;

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => setSubMode("compare")}
          className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            subMode === "compare" ? "bg-[#F6D58E]" : "bg-[#FFFDF8]"
          }`}
        >
          <Handshake className="h-4 w-4" /> 排队手拉手比多几
        </button>
        <button
          type="button"
          onClick={() => setSubMode("shop")}
          className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            subMode === "shop" ? "bg-[#F6D58E]" : "bg-[#FFFDF8]"
          }`}
        >
          <Store className="h-4 w-4" /> 绘本小商店（1元/5元/10元）
        </button>
        <button
          type="button"
          onClick={() => setDifficulty((d) => (d === 1 ? 2 : 1))}
          className="rounded-full border border-[#2B241E]/30 bg-[#FAF6EE] px-3.5 py-1.5 text-xs font-extrabold text-[#68594B]"
        >
          {difficulty === 1 ? "难度：10 以内基础（点我进阶）" : "难度：含 20 以内 / 10 元找零"}
        </button>
      </div>

      {loadError ? (
        <InlineRetryCard
          message={loadError}
          onRetry={() => loadChallenge(subMode, difficulty)}
        />
      ) : !problem ||
        !spec ||
        (subMode === "shop" && spec.kind !== "mini_shop") ||
        (subMode === "compare" && spec.kind !== "compare_diff") ? (
        <p className="py-10 font-bold text-[#68594B]">正在布置场景...</p>
      ) : subMode === "shop" ? (
        <MiniShopPanel
          childId={childId}
          problem={problem}
          solved={solved}
          onSolved={(msg) => {
            setSolved(true);
            setFeedback(msg);
            onStarEarned();
          }}
          onFeedback={setFeedback}
          onNext={() => loadChallenge("shop", difficulty)}
        />
      ) : (
        <div className="flex w-full flex-col items-center gap-5 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6">
          <div className="flex items-center justify-center gap-3">
            <p className="text-center text-base font-extrabold text-[#2B241E] sm:text-lg">
              {problem.prompt_zh}
            </p>
            <button
              type="button"
              aria-label="再听一遍题目"
              onClick={() => void speakText(problem.prompt_zh, "zh-CN")}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]"
            >
              <Volume2 className="h-5 w-5" />
            </button>
          </div>

          <div className="w-full overflow-x-auto">
            <div className="mx-auto flex w-fit flex-col gap-2 rounded-2xl bg-[#FAF6EE] p-4">
              <div className="flex items-center gap-2">
                {Array.from({ length: spec.left_count }, (_, idx) => {
                  const isSurplus = idx >= spec.right_count;
                  return (
                    <div key={idx} className="flex flex-col items-center gap-1">
                      <div
                        className={`flex h-12 w-12 items-center justify-center rounded-xl border-2 transition sm:h-14 sm:w-14 ${
                          paired && isSurplus
                            ? "scale-105 border-[#D96B43] bg-[#FEF6E0]"
                            : "border-[#2B241E]/15 bg-white"
                        }`}
                      >
                        <TokenIllustration iconKey={spec.icon_key} size={38} />
                      </div>

                      <div className="flex h-6 items-center justify-center">
                        {paired && !isSurplus && (
                          <div className="h-6 w-0.5 border-l-2 border-dashed border-[#388660]" />
                        )}
                        {paired && isSurplus && (
                          <span className="text-[11px] font-extrabold text-[#D96B43]">多出</span>
                        )}
                      </div>

                      <div
                        className={`flex h-12 w-12 items-center justify-center rounded-xl border-2 sm:h-14 sm:w-14 ${
                          !isSurplus
                            ? "border-[#2B241E]/15 bg-white"
                            : "border-dashed border-[#2B241E]/15 bg-transparent"
                        }`}
                      >
                        {!isSurplus && (
                          <TokenIllustration
                            iconKey={spec.secondary_icon_key || "star_blue"}
                            size={36}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playTapPop();
              const willPair = !paired;
              setPaired(willPair);
              if (willPair) {
                void speakText("手拉手对齐啦，数一数右边多出几个？", "zh-CN");
              }
            }}
            className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-5 py-2 text-sm font-extrabold text-[#2B241E] active:scale-95"
          >
            <Handshake className="h-4 w-4" />
            {paired ? "收起配对虚线" : "点我手拉手对齐配对！"}
          </button>

          <div className="grid w-full max-w-sm grid-cols-5 gap-2.5">
            {Array.from({ length: Math.max(5, Number(problem.expected_answer) + 1) }, (_, i) => i + 1).map((n) => {
              const isRight = solved && Number(problem.expected_answer) === n;
              const isWrong = wrongAns === String(n);
              return (
                <button
                  key={n}
                  type="button"
                  disabled={solved}
                  onClick={() => handleComparePick(n)}
                  className={`flex h-13 items-center justify-center rounded-2xl border-2 border-[#2B241E] text-2xl font-extrabold transition ${
                    isRight
                      ? "scale-105 bg-[#388660] text-white"
                      : isWrong
                        ? "animate-shake border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]"
                        : "bg-[#FFFDF8] hover:bg-[#F6D58E]"
                  }`}
                >
                  {n}
                </button>
              );
            })}
          </div>

          {solved && (
            <button
              type="button"
              onClick={() => loadChallenge("compare", difficulty)}
              className="rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-2.5 text-base font-extrabold text-white"
            >
              再来一题比多少 →
            </button>
          )}
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${
            solved ? "bg-[#EBF7F0] text-[#388660]" : "bg-[#FFF5EE] text-[#D96B43]"
          }`}
        >
          {solved && <Sparkles className="h-4 w-4 shrink-0" />}
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
}

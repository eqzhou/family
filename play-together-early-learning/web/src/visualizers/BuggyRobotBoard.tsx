import { CheckCircle2, Sparkles } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { playGentleNudge, playSuccessChime, playTapPop } from "../speech/soundEffects";
import type { BuggyRobotProblem } from "../types/api";
import { RobotBoboMascot, TokenIllustration } from "./SvgIcons";

interface BuggyProps {
  buggy: BuggyRobotProblem;
  disabled: boolean;
  feedbackStatus?: "idle" | "correct" | "retry" | "guided";
  onSelectStep: (stepIndex: string) => void;
}

function BuggyMiniVisual({ buggy }: { buggy: BuggyRobotProblem }): ReactElement | null {
  const data = buggy.visual_data ?? {};
  if (buggy.visual_kind === "count_groups") {
    const left = Number(data.left ?? 0);
    const right = Number(data.right ?? 0);
    if (left <= 0 || right <= 0) return null;
    return (
      <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] px-4 py-2.5">
        <div className="flex gap-1">
          {Array.from({ length: left }, (_, i) => (
            <TokenIllustration key={`l-${i}`} iconKey="star" size={24} />
          ))}
        </div>
        <span className="text-sm font-extrabold text-[#68594B]">+</span>
        <div className="flex gap-1">
          {Array.from({ length: right }, (_, i) => (
            <TokenIllustration key={`r-${i}`} iconKey="star_blue" size={24} />
          ))}
        </div>
      </div>
    );
  }
  if (buggy.visual_kind === "number_line") {
    const start = Number(data.start ?? 0);
    const delta = Number(data.delta ?? 0);
    const wrong = Number(data.wrong ?? 0);
    return (
      <div className="rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] px-4 py-2 text-xs font-extrabold text-[#68594B]">
        起点 {start}，应该 +{delta} → 波波误跳到了 <span className="text-[#D96B43]">{wrong}</span>
      </div>
    );
  }
  if (buggy.visual_kind === "shop_change") {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] px-4 py-2 text-xs font-extrabold text-[#204E7A]">
        <span>💵 实付 {String(data.paid ?? 10)} 元</span>
        <span>·</span>
        <span className="text-[#D96B43]">商品 ¥{String(data.price ?? 5)}</span>
      </div>
    );
  }
  if (buggy.visual_kind === "dual_ten_frame") {
    return (
      <div className="rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] px-4 py-2 text-xs font-extrabold text-[#68594B]">
        整盒 10 + 零散 {Number(data.whole ?? 12) - 10}，拿走 {String(data.sub ?? 5)} 个
      </div>
    );
  }
  if (buggy.visual_kind === "balance") {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] px-4 py-2 text-xs font-extrabold text-[#2B241E]">
        <span className="rounded-lg bg-[#DCEAF7] px-2.5 py-0.5">左盘 {String(data.left ?? 0)}</span>
        <span>＝</span>
        <span className="rounded-lg bg-[#DCEAF7] px-2.5 py-0.5">{String(data.right_known ?? 0)} + ?</span>
      </div>
    );
  }
  if (buggy.visual_kind === "reverse_plate") {
    return (
      <div className="rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] px-4 py-2 text-xs font-extrabold text-[#68594B]">
        吃掉 {String(data.eaten ?? 0)} 个 + 还剩 {String(data.remain ?? 0)} 个 = 原来有？
      </div>
    );
  }
  return null;
}

export function BuggyRobotBoard({
  buggy,
  disabled,
  feedbackStatus = "idle",
  onSelectStep,
}: BuggyProps): ReactElement {
  const [pickedIdx, setPickedIdx] = useState<number | null>(null);
  const [fixPicked, setFixPicked] = useState<string | null>(null);
  const [fixSolved, setFixSolved] = useState(false);

  useEffect(() => {
    setPickedIdx(null);
    setFixPicked(null);
    setFixSolved(false);
  }, [buggy.problem_id]);

  const showFixStage =
    (feedbackStatus === "correct" || feedbackStatus === "guided") &&
    (buggy.fix_choices?.length ?? 0) > 0;

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div className="flex items-center gap-4 rounded-2xl bg-[#EBF3FA] px-5 py-3.5">
        <RobotBoboMascot size={64} />
        <div>
          <p className="text-base font-extrabold text-[#2B241E] sm:text-lg">
            {buggy.robot_name} 把 <span className="text-[#D96B43]">{buggy.question_expr}</span> 算成了{" "}
            <span className="underline decoration-wavy decoration-[#D96B43]">
              {buggy.robot_wrong_answer}
            </span>
            ！
          </p>
          <p className="text-xs font-semibold text-[#68594B] sm:text-sm">
            第一步：点出哪一块草稿板开始算错啦！
          </p>
        </div>
      </div>

      <BuggyMiniVisual buggy={buggy} />

      <div className="grid w-full max-w-xl grid-cols-1 gap-2.5">
        {buggy.steps.map((st) => {
          const isPicked = pickedIdx === st.step_index;
          const isBuggy = st.step_index === buggy.buggy_step_index;
          const stateStyle =
            (isPicked && feedbackStatus === "correct") || (feedbackStatus === "guided" && isBuggy)
              ? "border-[#388660] bg-[#EBF7F0] ring-2 ring-[#388660]/25"
              : isPicked && feedbackStatus === "retry"
                ? "animate-shake border-[#D96B43] bg-[#FFF5EE]"
                : "border-[#2B241E]/25 bg-[#FFFDF8] hover:border-[#D96B43] hover:bg-[#FFF5EE]";
          return (
            <button
              key={st.step_index}
              type="button"
              disabled={disabled}
              onClick={() => {
                playTapPop();
                setPickedIdx(st.step_index);
                onSelectStep(String(st.step_index));
              }}
              className={`flex flex-col gap-1.5 rounded-2xl border-2 px-5 py-3.5 text-left transition active:scale-[0.99] sm:flex-row sm:items-center sm:justify-between ${stateStyle}`}
            >
              <span className="text-sm font-semibold text-[#2B241E] sm:text-base">{st.text_zh}</span>
              <span className="self-start rounded-xl bg-[#F3EAD8] px-3 py-1 text-sm font-extrabold text-[#2B241E] sm:self-auto">
                {st.math_expr}
              </span>
            </button>
          );
        })}
      </div>

      {showFixStage && (
        <div className="animate-pop flex w-full max-w-xl flex-col items-center gap-3 rounded-2xl border-2 border-[#388660]/40 bg-[#F4FBF7] p-4">
          <p className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#225C3E]">
            {fixSolved ? <CheckCircle2 className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
            {fixSolved
              ? `修好啦！${buggy.question_expr.replace("?", buggy.true_answer)}`
              : "第二步：帮波波把正确答案修好吧！点正确的数字："}
          </p>
          <div className="flex flex-wrap justify-center gap-2.5">
            {(buggy.fix_choices ?? []).map((choice) => {
              const isRight = fixSolved && choice === buggy.true_answer;
              const isWrong = fixPicked === choice && choice !== buggy.true_answer;
              return (
                <button
                  key={choice}
                  type="button"
                  disabled={fixSolved}
                  onClick={() => {
                    setFixPicked(choice);
                    if (choice === buggy.true_answer) {
                      playSuccessChime();
                      setFixSolved(true);
                    } else {
                      playGentleNudge();
                    }
                  }}
                  className={`min-h-11 min-w-16 rounded-xl border-2 border-[#2B241E] px-4 py-1.5 text-lg font-extrabold transition ${
                    isRight
                      ? "scale-105 bg-[#388660] text-white"
                      : isWrong
                        ? "animate-shake border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]"
                        : "bg-white hover:bg-[#F6D58E]"
                  }`}
                >
                  {choice}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

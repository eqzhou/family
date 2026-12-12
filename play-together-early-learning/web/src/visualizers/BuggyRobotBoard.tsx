import { type ReactElement, useState } from "react";
import { playTapPop } from "../speech/soundEffects";
import type { BuggyRobotProblem } from "../types/api";
import { RobotBoboMascot } from "./SvgIcons";

interface BuggyProps {
  buggy: BuggyRobotProblem;
  disabled: boolean;
  feedbackStatus?: "idle" | "correct" | "retry" | "guided";
  onSelectStep: (stepIndex: string) => void;
}

export function BuggyRobotBoard({
  buggy,
  disabled,
  feedbackStatus = "idle",
  onSelectStep,
}: BuggyProps): ReactElement {
  const [pickedIdx, setPickedIdx] = useState<number | null>(null);

  return (
    <div className="flex w-full flex-col items-center gap-5">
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
            点一点下面哪一块草稿板开始算错啦：
          </p>
        </div>
      </div>

      <div className="grid w-full max-w-xl grid-cols-1 gap-3">
        {buggy.steps.map((st) => {
          const isPicked = pickedIdx === st.step_index;
          const stateStyle =
            (isPicked && feedbackStatus === "correct") || (feedbackStatus === "guided" && st.step_index === buggy.buggy_step_index)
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
              className={`flex flex-col gap-2 rounded-2xl border-2 px-5 py-4 text-left transition active:scale-[0.99] sm:flex-row sm:items-center sm:justify-between ${stateStyle}`}
            >
              <span className="text-base font-semibold text-[#2B241E]">{st.text_zh}</span>
              <span className="self-start rounded-xl bg-[#F3EAD8] px-3.5 py-1.5 text-sm font-extrabold text-[#2B241E] sm:self-auto">
                {st.math_expr}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

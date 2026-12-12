import { RotateCcw, Sparkles } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { speakText } from "../speech/speechBridge";
import { playMarimbaStep, playTapPop } from "../speech/soundEffects";
import type { MathProblem } from "../types/api";
import { NumberSenseVisualRenderer } from "./NumberSenseVisuals";
import { TokenIllustration } from "./SvgIcons";
export { BuggyRobotBoard } from "./BuggyRobotBoard";

interface MathStageProps {
  problem: MathProblem;
  disabled: boolean;
  feedbackStatus: "idle" | "correct" | "retry" | "guided";
  onSubmitAnswer: (answer: string) => void;
}

const NUMBER_SENSE_KINDS = new Set([
  "flash_dots",
  "number_line",
  "plate_split",
  "compare_diff",
  "mini_shop",
]);

export function MathProblemBoard({
  problem,
  disabled,
  feedbackStatus,
  onSubmitAnswer,
}: MathStageProps): ReactElement {
  const [makeTenAnimated, setMakeTenAnimated] = useState(false);
  const [countedCells, setCountedCells] = useState<string[]>([]);
  const [lastTappedAns, setLastTappedAns] = useState<string | null>(null);

  useEffect(() => {
    setMakeTenAnimated(false);
    setCountedCells([]);
    setLastTappedAns(null);
  }, [problem.problem_id]);

  const spec = problem.visual_spec;
  const guided = feedbackStatus === "guided";
  const highlighted = guided ? problem.expected_answer : lastTappedAns;
  const stageMax = problem.stage === "M0" ? 6 : problem.stage === "M1" ? 10 : 20;
  const maxKeypad = Math.max(stageMax, Number(problem.expected_answer) || 0);
  const keypadNumbers = Array.from({ length: maxKeypad + 1 }, (_, i) => i);

  const handleTapCounterCell = (cellKey: string) => {
    if (countedCells.includes(cellKey)) {
      playTapPop();
      setCountedCells((prev) => prev.filter((k) => k !== cellKey));
      return;
    }
    const nextOrder = countedCells.length + 1;
    setCountedCells((prev) => [...prev, cellKey]);
    playMarimbaStep(nextOrder - 1);
    void speakText(String(nextOrder), "zh-CN");
  };

  const handleChoose = (val: string) => {
    playTapPop();
    setLastTappedAns(val);
    onSubmitAnswer(val);
  };

  const renderSingleFrame = (
    framePrefix: string,
    cells: number,
    filledPrimary: number,
    filledSecondary: number,
  ): ReactElement => {
    return (
      <div className="grid grid-cols-5 gap-1 rounded-2xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] p-1.5 shadow-sm sm:gap-2.5 sm:p-3.5">
        {Array.from({ length: cells }, (_, idx) => {
          const isPrimary = idx < filledPrimary;
          const isSecondary = !isPrimary && idx < filledPrimary + filledSecondary;
          const hasItem = isPrimary || isSecondary;
          const cellKey = `${framePrefix}-${idx}`;
          const countIdx = countedCells.indexOf(cellKey);

          return (
            <button
              key={idx}
              type="button"
              disabled={!hasItem}
              onClick={() => handleTapCounterCell(cellKey)}
              className={`relative flex size-[min(13vw,52px)] items-center justify-center rounded-xl border-2 transition sm:h-15 sm:w-15 ${
                hasItem
                  ? countIdx >= 0
                    ? "border-[#388660] bg-[#EBF7F0] scale-105"
                    : "border-dashed border-[#68594B]/35 bg-[#FAF6EE] hover:border-[#D96B43]"
                  : "border-dashed border-[#68594B]/20 bg-[#FAF6EE]/60"
              }`}
            >
              {isPrimary && <TokenIllustration iconKey={spec.icon_key} size={38} />}
              {isSecondary && (
                <TokenIllustration
                  iconKey={spec.secondary_icon_key || "star"}
                  size={38}
                  tintHex="#3578B8"
                />
              )}
              {countIdx >= 0 && (
                <span className="animate-pop absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#388660] text-xs font-extrabold text-white shadow">
                  {countIdx + 1}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  const renderVisual = (): ReactElement => {
    if (NUMBER_SENSE_KINDS.has(spec.kind)) {
      return <NumberSenseVisualRenderer spec={spec} problemId={problem.problem_id} keepVisible={guided || feedbackStatus === "retry"} />;
    }

    if (spec.kind === "ten_frame" && spec.frame_cells === 20) {
      const needForTen = Math.max(0, 10 - spec.primary_count);
      const moved = makeTenAnimated ? Math.min(needForTen, spec.secondary_count) : 0;
      return (
        <div className="flex flex-col items-center gap-3.5">
          <div className="flex flex-wrap items-center justify-center gap-4">
            {renderSingleFrame("left", 10, spec.primary_count, moved)}
            {renderSingleFrame("right", 10, 0, spec.secondary_count - moved)}
          </div>
          <div className="flex items-center gap-2 text-xs font-bold text-[#68594B]">
            <span>用小手指点图案逐个报数（已数 {countedCells.length} 个）</span>
            {countedCells.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  playTapPop();
                  setCountedCells([]);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/25 bg-[#FFFDF8] px-2.5 py-0.5 text-[11px] font-extrabold text-[#2B241E]"
              >
                <RotateCcw className="h-3 w-3" /> 重数
              </button>
            )}
          </div>
          {spec.interactive_make_ten && needForTen > 0 && (
            <button
              type="button"
              onClick={() => {
                setCountedCells([]);
                setMakeTenAnimated((prev) => !prev);
              }}
              className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-5 py-2 text-sm font-extrabold text-[#2B241E] shadow-sm transition hover:bg-[#F2C86B]"
            >
              <Sparkles className="h-4 w-4" />
              {makeTenAnimated ? "还原刚才摆法" : `点我搬 ${needForTen} 个凑满左边 10 格！`}
            </button>
          )}
        </div>
      );
    }

    if (spec.kind === "ten_frame") {
      return (
        <div className="flex flex-col items-center gap-2">
          {renderSingleFrame("main", spec.frame_cells, spec.primary_count, spec.secondary_count)}
          <div className="flex items-center gap-2 text-xs font-bold text-[#68594B]">
            <span>用小手指点图案逐个报数（已数 {countedCells.length} 个）</span>
            {countedCells.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  playTapPop();
                  setCountedCells([]);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/25 bg-[#FFFDF8] px-2.5 py-0.5 text-[11px] font-extrabold text-[#2B241E]"
              >
                <RotateCcw className="h-3 w-3" /> 重数
              </button>
            )}
          </div>
        </div>
      );
    }

    if (spec.kind === "number_bond") {
      return (
        <div className="flex flex-col items-center gap-3 py-2">
          <div className="flex h-18 w-24 items-center justify-center rounded-2xl border-2 border-[#2B241E] bg-[#F6D58E] text-3xl font-extrabold">
            {spec.whole}
          </div>
          <div className="flex items-center gap-12">
            <div className="h-6 w-0.5 -rotate-25 bg-[#2B241E]" />
            <div className="h-6 w-0.5 rotate-25 bg-[#2B241E]" />
          </div>
          <div className="flex items-center gap-8">
            <div className="flex h-18 w-22 items-center justify-center rounded-2xl border-2 border-[#2B241E] bg-[#FFFDF8] text-3xl font-bold">
              {spec.part_a}
            </div>
            <div className="flex h-18 w-22 items-center justify-center rounded-2xl border-2 border-dashed border-[#D96B43] bg-[#FFF5EE] text-3xl font-extrabold text-[#D96B43]">
              ?
            </div>
          </div>
        </div>
      );
    }

    if (spec.kind === "compare_groups") {
      return (
        <div className="grid w-full max-w-lg grid-cols-2 gap-2 sm:gap-4">
          {[
            { label: "左边", count: spec.left_count, icon: spec.icon_key },
            { label: "右边", count: spec.right_count, icon: spec.secondary_icon_key },
          ].map((grp) => {
            const isPicked = highlighted === grp.label;
            const ringStyle =
              isPicked && (guided || feedbackStatus === "correct")
                ? "scale-103 border-[#388660] bg-[#EBF7F0] ring-4 ring-[#388660]/25"
                : isPicked && feedbackStatus === "retry"
                  ? "animate-shake border-[#D96B43] bg-[#FFF5EE]"
                  : "border-[#2B241E] bg-[#FFFDF8] hover:-translate-y-0.5 hover:bg-[#FFF9EB]";
            return (
              <button
                key={grp.label}
                type="button"
                disabled={disabled}
                onClick={() => handleChoose(grp.label)}
                className={`flex flex-col items-center gap-3 rounded-2xl border-2 p-2 transition sm:p-5 ${ringStyle}`}
              >
                <span className="rounded-full bg-[#F3EAD8] px-3.5 py-1 text-sm font-extrabold text-[#2B241E]">
                  选{grp.label}
                </span>
                <div className="flex flex-wrap justify-center gap-2">
                  {Array.from({ length: grp.count }, (_, idx) => (
                    <TokenIllustration key={idx} iconKey={grp.icon} size={40} />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      );
    }

    if (spec.kind === "pattern_train") {
      return (
        <div className="flex flex-col items-center gap-5">
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] p-3.5">
            {spec.sequence_icons.map((ic, idx) => (
              <div
                key={idx}
                className="flex h-14 w-14 items-center justify-center rounded-xl border border-[#2B241E]/20 bg-[#FAF6EE]"
              >
                <TokenIllustration iconKey={ic} size={40} />
              </div>
            ))}
            <div className="flex h-14 w-14 items-center justify-center rounded-xl border-2 border-dashed border-[#D96B43] bg-[#FFF5EE] text-2xl font-extrabold text-[#D96B43]">
              ?
            </div>
          </div>
          <div className="flex items-center gap-4">
            {spec.choice_options.map((opt) => {
              const isPicked = highlighted === opt;
              const optStyle =
                isPicked && (guided || feedbackStatus === "correct")
                  ? "scale-110 border-[#388660] bg-[#EBF7F0] ring-4 ring-[#388660]/25"
                  : isPicked && feedbackStatus === "retry"
                    ? "animate-shake border-[#D96B43] bg-[#FFF5EE]"
                    : "border-[#2B241E] bg-[#FFFDF8] hover:scale-105 hover:bg-[#F6D58E]/40";
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleChoose(opt)}
                  className={`flex h-18 w-18 items-center justify-center rounded-2xl border-2 shadow-sm transition ${optStyle}`}
                >
                  <TokenIllustration iconKey={opt} size={48} />
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center gap-3 py-2">
        <div className="flex flex-wrap items-center justify-center gap-6 rounded-2xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] px-6 py-5 sm:gap-10">
          <div className="flex flex-col items-center gap-1">
            <span className="text-xs font-bold text-[#68594B]">左盘重量</span>
            <div className="flex h-15 w-20 items-center justify-center rounded-xl bg-[#DCEAF7] text-2xl font-extrabold">
              {spec.left_total}
            </div>
          </div>
          <div className="text-2xl font-bold text-[#388660]">＝</div>
          <div className="flex flex-col items-center gap-1">
            <span className="text-xs font-bold text-[#68594B]">右盘重量</span>
            <div className="flex items-center gap-2">
              <div className="flex h-15 w-15 items-center justify-center rounded-xl bg-[#DCEAF7] text-2xl font-extrabold">
                {spec.right_known}
              </div>
              <span className="text-xl font-bold">+</span>
              <div className="flex h-15 w-15 items-center justify-center rounded-xl border-2 border-dashed border-[#D96B43] bg-[#FFF5EE] text-2xl font-extrabold text-[#D96B43]">
                ?
              </div>
            </div>
          </div>
        </div>
        <div className="h-2.5 w-48 rounded-full bg-[#2B241E]" />
      </div>
    );
  };

  return (
    <div className="flex w-full flex-col items-center gap-5">
      <div className="inline-block rounded-2xl bg-[#F3EAD8] px-6 py-2 text-2xl font-extrabold tracking-wide text-[#2B241E]">
        {problem.equation_display}
      </div>

      {renderVisual()}

      {problem.input_mode === "keypad" && (
        <div className="grid w-full max-w-md grid-cols-5 gap-2 pt-2 sm:max-w-xl sm:grid-cols-7 sm:gap-2.5">
          {keypadNumbers.map((num) => {
            const valStr = String(num);
            const isSelected = highlighted === valStr;
            const stateStyle =
              isSelected && (guided || feedbackStatus === "correct")
                ? "bg-[#388660] text-white scale-105"
                : isSelected && feedbackStatus === "retry"
                  ? "animate-shake bg-[#FFF5EE] border-[#D96B43] text-[#D96B43]"
                  : "bg-[#FFFDF8] text-[#2B241E] hover:bg-[#F6D58E]";

            return (
              <button
                key={num}
                type="button"
                disabled={disabled}
                onClick={() => handleChoose(valStr)}
                className={`flex h-13 w-full items-center justify-center rounded-2xl border-2 border-[#2B241E] text-xl font-extrabold shadow-[0_3px_8px_rgba(43,36,30,0.07)] transition active:translate-y-0.5 ${guided ? "" : "disabled:opacity-50"} ${stateStyle}`}
              >
                {num}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

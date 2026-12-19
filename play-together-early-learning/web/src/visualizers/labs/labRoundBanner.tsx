import { Check } from "lucide-react";
import type { ReactElement } from "react";
import { FLASH_ROUND_SIZE, flashQuestionNumber } from "./flashRoundProgress";

interface Props {
  completedCount: number;
  solved: boolean;
  completedRounds: number;
  roundSize?: number;
  labelPrefix?: string;
}

export function LabRoundBanner({
  completedCount,
  solved,
  completedRounds,
  roundSize = FLASH_ROUND_SIZE,
  labelPrefix = "本轮",
}: Props): ReactElement {
  const roundDone = completedCount >= roundSize;
  const questionNumber = Math.min(roundSize, flashQuestionNumber(completedCount, solved));

  return (
    <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs font-bold text-[#68594B]">
      <span>
        {roundDone
          ? `${labelPrefix} ${roundSize}/${roundSize} 题完成！`
          : `${labelPrefix}第 ${questionNumber} / ${roundSize} 题`}
      </span>
      <ol aria-label={`${labelPrefix} ${roundSize} 题进度`} className="flex items-center gap-1.5">
        {Array.from({ length: roundSize }, (_, i) => {
          const done = i < completedCount;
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
  );
}

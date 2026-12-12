import { Eye, Zap } from "lucide-react";
import type { CSSProperties, ReactElement } from "react";
import type { MathProblem } from "../../types/api";
import { InlineRetryCard } from "../InlineRetryCard";
import { TokenIllustration } from "../SvgIcons";

const DICE_POSITIONS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const SCATTER_SLOTS: Array<[number, number]> = [
  [18, 14], [50, 12], [82, 15], [30, 40], [68, 39],
  [16, 68], [48, 65], [80, 69], [32, 89], [68, 89],
];

interface Props {
  problem: MathProblem | null;
  loadError: string;
  visible: boolean;
  solved: boolean;
  keepOpenForScaffold: boolean;
  flashNonce: number;
  flashMs: number;
  onRetryLoad: () => void;
  onFlashAgain: () => void;
}

export function FlashCardStage({
  problem,
  loadError,
  visible,
  solved,
  keepOpenForScaffold,
  flashNonce,
  flashMs,
  onRetryLoad,
  onFlashAgain,
}: Props): ReactElement {
  const spec = problem?.visual_spec;
  const total = spec?.primary_count ?? 0;
  const groupA = spec?.flash_group_a ?? Math.ceil(total / 2);
  const groupB = Math.max(0, total - groupA);
  const layout = spec?.flash_layout ?? "split_groups";
  const iconKey = spec?.icon_key ?? "strawberry";

  return (
    <div className="relative flex min-h-[230px] w-full max-w-lg flex-col items-center justify-center overflow-hidden rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] px-2 py-5 shadow-sm sm:px-6">
      {loadError ? (
        <InlineRetryCard message={loadError} onRetry={onRetryLoad} />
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
            <div className="relative h-56 w-full max-w-sm rounded-2xl bg-[#FAF6EE]/80">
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
            <div className="grid w-full max-w-sm grid-cols-2 items-center gap-2 sm:gap-5">
              <div
                className={`flex flex-wrap items-center justify-center gap-1 rounded-2xl border-2 p-1 [container-type:inline-size] [&>img]:max-h-[30cqw] [&>img]:max-w-[30cqw] ${
                  solved ? "border-[#388660] bg-[#EBF7F0]" : "border-dashed border-[#D96B43]/35 bg-[#FFF9EB]"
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
                  className={`flex flex-wrap items-center justify-center gap-1 rounded-2xl border-2 p-1 [container-type:inline-size] [&>img]:max-h-[30cqw] [&>img]:max-w-[30cqw] ${
                    solved ? "border-[#2F72B0] bg-[#EBF3FA]" : "border-dashed border-[#2F72B0]/35 bg-[#F4F9FE]"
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
            onClick={onFlashAgain}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-5 py-2.5 text-sm font-extrabold text-[#2B241E] active:scale-95"
          >
            <Eye className="h-4 w-4" /> 再闪一次看看
          </button>
        </div>
      )}
    </div>
  );
}

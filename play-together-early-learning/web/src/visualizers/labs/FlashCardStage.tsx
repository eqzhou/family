import { Eye, Zap } from "lucide-react";
import type { CSSProperties, ReactElement } from "react";
import type { MathProblem } from "../../types/api";
import { InlineRetryCard } from "../InlineRetryCard";
import { FlashRepresentation } from "./flashRepresentations";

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
    <div className="relative flex min-h-[236px] w-full max-w-lg flex-col items-center justify-center overflow-hidden rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] px-2 py-5 shadow-sm sm:px-6">
      {loadError ? (
        <InlineRetryCard message={loadError} onRetry={onRetryLoad} />
      ) : !problem ? (
        <p className="font-bold text-[#68594B]">正在准备快闪卡牌...</p>
      ) : visible ? (
        <>
          <FlashRepresentation
            layout={layout}
            problemId={problem.problem_id}
            total={total}
            groupA={groupA}
            groupB={groupB}
            iconKey={iconKey}
            solved={solved}
          />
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

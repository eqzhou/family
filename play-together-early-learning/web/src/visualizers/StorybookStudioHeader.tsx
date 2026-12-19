import { ArrowLeft, BookOpen, PlusCircle, Star } from "lucide-react";
import type { ReactElement } from "react";

interface Props {
  tab: "read" | "create";
  illustratedCount: number;
  availableStars: number;
  burstKey: number;
  onBack: () => void;
  onSelectTab: (tab: "read" | "create") => void;
}

export function StorybookStudioHeader({
  tab,
  illustratedCount,
  availableStars,
  burstKey,
  onBack,
  onSelectTab,
}: Props): ReactElement {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] px-4 py-2 text-sm font-bold text-[#2B241E] hover:bg-[#F3EAD8]"
      >
        <ArrowLeft className="h-4 w-4" /> 返回分科工坊
      </button>

      <div className="flex flex-wrap items-center gap-2">
        <div
          key={`star-${burstKey}`}
          className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#D89216]/45 bg-[#FEF6E0] px-3 py-1.5 text-xs font-extrabold text-[#7D520A] ${
            burstKey > 0 ? "animate-star-bump" : ""
          }`}
        >
          <Star className="h-3.5 w-3.5 fill-[#D89216] text-[#D89216]" />
          星罐 {availableStars}
        </div>
        <div className="flex rounded-2xl border-2 border-[#2B241E] bg-[#FAF6EE] p-1 text-xs font-extrabold sm:text-sm">
          <button
            type="button"
            aria-pressed={tab === "read"}
            onClick={() => onSelectTab("read")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 transition ${
              tab === "read" ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
            }`}
          >
            <BookOpen className="h-4 w-4" /> 书架 ({illustratedCount})
          </button>
          <button
            type="button"
            aria-pressed={tab === "create"}
            onClick={() => onSelectTab("create")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 transition ${
              tab === "create" ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
            }`}
          >
            <PlusCircle className="h-4 w-4" /> 创作新绘本
          </button>
        </div>
      </div>
    </header>
  );
}

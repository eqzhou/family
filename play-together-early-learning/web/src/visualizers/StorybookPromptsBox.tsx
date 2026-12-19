import { ChevronDown, ChevronUp, MessageCircleQuestion, Sparkles } from "lucide-react";
import { type ReactElement, useState } from "react";

interface Props {
  parentPromptZh?: string;
  isLastPage: boolean;
  reviewQuestions?: string[];
}

export function StorybookPromptsBox({
  parentPromptZh,
  isLastPage,
  reviewQuestions,
}: Props): ReactElement | null {
  const [open, setOpen] = useState(false);
  const hasPrompt = Boolean(parentPromptZh?.trim());
  const hasReview = isLastPage && Boolean(reviewQuestions && reviewQuestions.length > 0);
  if (!hasPrompt && !hasReview) return null;

  return (
    <div className="space-y-2">
      {hasPrompt && (
        <div className="rounded-2xl border border-[#388660]/25 bg-[#F4FBF7] px-3.5 py-2.5">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-2 text-xs font-extrabold text-[#225C3E]"
          >
            <span className="inline-flex items-center gap-1.5">
              <MessageCircleQuestion className="h-4 w-4" /> 亲子共读小提问
            </span>
            {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          {open && (
            <p className="mt-2 text-sm font-semibold leading-relaxed text-[#2B241E]">
              {parentPromptZh}
            </p>
          )}
        </div>
      )}

      {hasReview && reviewQuestions && (
        <div className="rounded-2xl border border-[#D89216]/35 bg-[#FEF6E0] p-3.5">
          <p className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-extrabold text-[#7D520A]">
            <Sparkles className="h-4 w-4" /> 读完小互动 · 2 个趣味回顾题
          </p>
          <ul className="list-inside list-disc space-y-1 text-sm font-semibold text-[#43372C]">
            {reviewQuestions.slice(0, 2).map((q, idx) => (
              <li key={idx}>{q}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

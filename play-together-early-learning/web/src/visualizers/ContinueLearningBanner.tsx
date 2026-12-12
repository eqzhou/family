import { Clock3, Play } from "lucide-react";
import type { ReactElement } from "react";
import type { StudioCardDef, StudioChoice } from "../data/studioCatalog";
import { describeResume, formatRelativeResumeTime } from "../services/resumeUi";
import { playTapPop } from "../speech/soundEffects";
import type { ResumeCursor, ResumeState } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  childName: string;
  resume: ResumeState;
  studioCard: StudioCardDef;
  compact?: boolean;
  onResume: (studio: StudioChoice, cursor: ResumeCursor) => void;
}

export function ContinueLearningBanner({
  childName, resume, studioCard, compact = false, onResume,
}: Props): ReactElement {
  const { title, action, position, detail } = describeResume(resume, studioCard.title);
  const marker = position ? `${100 * position.current / position.total}%` : null;
  return (
    <button
      type="button"
      onClick={() => {
        playTapPop();
        onResume(resume.studio, resume.cursor);
      }}
      className={`flex w-full min-w-0 items-center gap-3 border border-[#388660]/30 bg-gradient-to-br from-[#E3F5E9] to-[#F6FCF4] text-left transition hover:border-[#327451] active:scale-[0.99] ${compact ? "rounded-2xl p-3" : "paper-card h-full rounded-3xl p-4 sm:px-5"}`}
    >
      {!compact && <span className="hidden shrink-0 sm:block"><TokenIllustration iconKey={studioCard.artIcon} size={60} /></span>}
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <span className="flex items-center gap-1.5 text-xs font-bold text-[#225C3E]">
          <Clock3 className="size-3.5 shrink-0" />
          <span><span className="sr-only">{childName}，</span>上次玩过 · {formatRelativeResumeTime(resume.updated_at)}</span>
        </span>
        <span className="mt-1 block font-extrabold text-[#2B241E]">{title}</span>
        {detail && <span className="mt-0.5 block text-xs font-semibold leading-relaxed text-[#4C5A51]">{detail}</span>}
        {marker && (
          <span aria-hidden="true" className="relative mt-2 block h-2 max-w-48 rounded-full bg-[#C9E4D5]">
            <span className="block h-full rounded-full bg-[#327451]" style={{ width: marker }} />
            <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#225C3E] bg-white"
              style={{ left: marker }} />
          </span>
        )}
      </span>
      <span className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-[#327451] px-3 text-sm font-extrabold text-white">
        <Play className="size-3.5 fill-white" /> {action}
      </span>
    </button>
  );
}

import { Clock3, Play } from "lucide-react";
import type { ReactElement } from "react";
import type { StudioCardDef, StudioChoice } from "../data/studioCatalog";
import { formatRelativeResumeTime } from "../services/resumeUi";
import { playTapPop } from "../speech/soundEffects";
import type { ResumeCursor, ResumeState } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  childName: string;
  resume: ResumeState;
  studioCard: StudioCardDef;
  onResume: (studio: StudioChoice, cursor: ResumeCursor) => void;
}

export function ContinueLearningBanner({
  childName,
  resume,
  studioCard,
  onResume,
}: Props): ReactElement {
  const relTime = formatRelativeResumeTime(resume.updated_at);

  return (
    <section
      aria-label="继续上次学习"
      className="paper-card flex h-full flex-col items-start justify-between gap-4 rounded-3xl border-2 border-[#388660]/35 bg-gradient-to-r from-[#EDF9F2] via-[#FFFDF8] to-[#FFF9EB] px-5 py-4 sm:flex-row sm:items-center sm:px-6"
    >
      <div className="flex items-center gap-3.5">
        <div className="shrink-0">
          <TokenIllustration iconKey={studioCard.artIcon} size={64} />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#DDF2E5] px-2.5 py-0.5 text-[11px] font-extrabold text-[#225C3E]">
              <Clock3 className="h-3 w-3" /> 上次进度 · {relTime}
            </span>
            <span className="text-xs font-bold text-[#68594B]">{childName}上次玩到这里</span>
          </div>
          <h2 className="mt-1 text-lg font-extrabold text-[#2B241E] sm:text-xl">
            {resume.title_zh || studioCard.title}
          </h2>
          {resume.subtitle_zh && (
            <p className="mt-0.5 text-xs font-semibold text-[#5C4E41] sm:text-sm">
              {resume.subtitle_zh}
            </p>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          playTapPop();
          onResume(resume.studio, resume.cursor);
        }}
        className="tactile-btn inline-flex shrink-0 items-center gap-2 rounded-full border-[#2B241E] bg-[#388660] px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-[#2F7251]"
      >
        <Play className="h-4 w-4 fill-white" /> {resume.cursor.completed === true ? "开始新一组" : "接着玩"} →
      </button>
    </section>
  );
}

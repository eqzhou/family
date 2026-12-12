import { Sparkles, Volume2 } from "lucide-react";
import type { ReactElement } from "react";
import type { StudioChoice } from "../data/studioCatalog";
import { playTapPop } from "../speech/soundEffects";
import { speakText } from "../speech/speechBridge";
import type { ReviewQueueSummary } from "../types/api";

interface Props {
  childName: string;
  reviewQueue: ReviewQueueSummary;
  onStartReviewTrack: (studio: StudioChoice) => void;
}

export function TodayReviewBanner({
  childName,
  reviewQueue,
  onStartReviewTrack,
}: Props): ReactElement | null {
  if (reviewQueue.due_total <= 0) return null;

  const mathPreview = reviewQueue.math_due
    .slice(0, 2)
    .map((item) => item.label)
    .join("、");
  const englishPreview = reviewQueue.english_due
    .slice(0, 3)
    .map((item) => item.label)
    .join(" · ");

  const choices = [
    reviewQueue.math_due_count > 0 && "玩数学",
    reviewQueue.english_due_count > 0 && "听英语",
  ].filter(Boolean);
  if (!choices.length) return null;
  const voicePrompt = `${childName}，想再玩一次吗？可以点一下${choices.join("，或者")}。`;

  return (
    <section className="paper-card flex h-full flex-col justify-between gap-3 rounded-3xl border-2 border-[#D89216]/45 bg-gradient-to-r from-[#FFF9EA] via-[#FFFDF8] to-[#FFF5EE] px-5 py-4">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FCE8B2] text-[#9A630D]">
          <Sparkles className="h-5 w-5" />
        </div>
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-extrabold text-[#2B241E] sm:text-lg">
              还记得这些吗？
            </h2>
            <span className="rounded-full bg-[#FCE8B2] px-2.5 py-0.5 text-[11px] font-extrabold text-[#7D520A]">
              温习一下
            </span>
          </div>
          <p className="mt-0.5 text-xs font-semibold text-[#68594B] sm:text-sm">
            {mathPreview ? `数学：${mathPreview}` : ""}
            {mathPreview && englishPreview ? " ｜ " : ""}
            {englishPreview ? `英语：${englishPreview}` : ""}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-label="听今日复习提醒"
          onClick={() => {
            playTapPop();
            void speakText(voicePrompt, "zh-CN", { style: "story_zh" });
          }}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-[#2B241E]/20 bg-white text-[#2B241E] transition hover:bg-[#F6D58E]"
        >
          <Volume2 className="h-4 w-4" />
        </button>

        {reviewQueue.math_due_count > 0 && (
          <button
            type="button"
            onClick={() => {
              playTapPop();
              onStartReviewTrack("math");
            }}
            className="tactile-btn min-h-11 rounded-full border-[#9C441F] bg-[#B74D29] px-4 py-1.5 text-sm font-extrabold text-white hover:bg-[#C55B34]"
          >
            玩数学
          </button>
        )}

        {reviewQueue.english_due_count > 0 && (
          <button
            type="button"
            onClick={() => {
              playTapPop();
              onStartReviewTrack("english");
            }}
            className="tactile-btn min-h-11 rounded-full border-[#1D4E7A] bg-[#256599] px-4 py-1.5 text-sm font-extrabold text-white hover:bg-[#245C91]"
          >
            听英语
          </button>
        )}
      </div>
    </section>
  );
}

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

  const voicePrompt = `${childName}，今天有 ${reviewQueue.due_total} 个学过的小本领到期回来打招呼啦！点下面的复习按钮玩一轮，记忆会更牢固哦！`;

  return (
    <section className="paper-card flex h-full flex-col justify-between gap-3 rounded-3xl border-2 border-[#D89216]/45 bg-gradient-to-r from-[#FFF9EA] via-[#FFFDF8] to-[#FFF5EE] px-5 py-4 sm:flex-row sm:items-center">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FCE8B2] text-[#9A630D]">
          <Sparkles className="h-5 w-5" />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-extrabold text-[#2B241E] sm:text-lg">
              今日记忆巩固（{reviewQueue.due_total} 项到期）
            </h2>
            <span className="rounded-full bg-[#FCE8B2] px-2.5 py-0.5 text-[11px] font-extrabold text-[#7D520A]">
              间隔复习
            </span>
          </div>
          <p className="mt-0.5 text-xs font-semibold text-[#68594B] sm:text-sm">
            {mathPreview ? `数学：${mathPreview}` : ""}
            {mathPreview && englishPreview ? " ｜ " : ""}
            {englishPreview ? `English: ${englishPreview}` : ""}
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
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2B241E]/20 bg-white text-[#2B241E] transition hover:bg-[#F6D58E]"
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
            className="tactile-btn rounded-full border-[#9C441F] bg-[#D96B43] px-4 py-1.5 text-xs font-extrabold text-white hover:bg-[#C55B34] sm:text-sm"
          >
            巩固数学（{reviewQueue.math_due_count}）→
          </button>
        )}

        {reviewQueue.english_due_count > 0 && (
          <button
            type="button"
            onClick={() => {
              playTapPop();
              onStartReviewTrack("english");
            }}
            className="tactile-btn rounded-full border-[#1D4E7A] bg-[#2F72B0] px-4 py-1.5 text-xs font-extrabold text-white hover:bg-[#245C91] sm:text-sm"
          >
            巩固英语（{reviewQueue.english_due_count}）→
          </button>
        )}
      </div>
    </section>
  );
}

import { ArrowLeft, RefreshCw, Sparkles, Star, Volume2 } from "lucide-react";
import type { ReactElement } from "react";
import type { MissionStep, StepSubmissionResult } from "../types/api";
import { CelebrationBurst } from "./CelebrationBurst";
import { TokenIllustration } from "./SvgIcons";

export function MissionHeaderBar({
  trackLabel,
  steps,
  stepIdx,
  resumed,
  availableStars,
  sessionStars,
  onExit,
  onRestartNew,
}: {
  trackLabel: string;
  steps?: MissionStep[];
  stepIdx: number;
  resumed?: boolean;
  availableStars: number;
  sessionStars: number;
  onExit: () => void;
  onRestartNew: () => void;
}): ReactElement {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#2B241E]/15 bg-[#FFFDF8] px-5 py-3.5">
      <button
        type="button"
        onClick={onExit}
        className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold text-[#68594B] hover:bg-[#F3EAD8]"
      >
        <ArrowLeft className="h-4 w-4" /> 返回 · {trackLabel}
      </button>

      {steps && (
        <div className="flex items-center gap-2">
          {steps.map((s, idx) => (
            <div
              key={s.step_id}
              className={`h-3.5 w-8 rounded-full border border-[#2B241E]/40 transition ${
                idx < stepIdx
                  ? "bg-[#388660]"
                  : idx === stepIdx
                    ? "bg-[#F6D58E]"
                    : "bg-[#FAF6EE]"
              }`}
            />
          ))}
        </div>
      )}

      <div className="flex items-center gap-2">
        {resumed && (
          <button
            type="button"
            onClick={onRestartNew}
            className="inline-flex items-center gap-1 rounded-full border border-[#388660]/35 bg-[#EDF9F2] px-2.5 py-1 text-xs font-extrabold text-[#225C3E] hover:bg-[#DDF2E5]"
          >
            <RefreshCw className="h-3 w-3" /> 已续学 · 换新题
          </button>
        )}
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF6E0] px-3 py-1 text-xs font-extrabold text-[#7D520A]">
          <Star className="h-3.5 w-3.5 fill-[#D89216] text-[#D89216]" /> 星罐 {availableStars}
          {sessionStars > 0 ? ` (+${sessionStars})` : ""}
        </span>
      </div>
    </header>
  );
}

export function MissionFinishedCard({
  trackLabel,
  burstKey,
  onReplayNew,
  onOpenDrawingBook,
  onExit,
}: {
  trackLabel: string;
  burstKey: number;
  onReplayNew: () => void;
  onOpenDrawingBook: () => void;
  onExit: () => void;
}): ReactElement {
  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-6 px-6 py-10 text-center">
      <CelebrationBurst burstKey={burstKey} />
      <div className="animate-float-slow">
        <TokenIllustration iconKey="trophy_crown" size={124} />
      </div>
      <div className="inline-flex items-center gap-2 rounded-full bg-[#FEF6E0] px-5 py-2 text-base font-extrabold text-[#7D520A]">
        <Sparkles className="h-5 w-5 text-[#D89216]" /> {trackLabel} · 这一组结束啦
      </div>
      <h1 className="text-2xl font-extrabold text-[#2B241E] sm:text-3xl">
        伸个懒腰，让眼睛休息一下吧！
      </h1>
      <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
        <button
          type="button"
          onClick={onReplayNew}
          className="tactile-btn rounded-full border-[#225C3E] bg-[#388660] px-7 py-3 text-base font-extrabold text-white"
        >
          再玩一组
        </button>
        <button
          type="button"
          onClick={onOpenDrawingBook}
          className="tactile-btn rounded-full border-[#2B241E] bg-[#F6D58E] px-7 py-3 text-base font-extrabold text-[#2B241E]"
        >
          去画画
        </button>
        <button
          type="button"
          onClick={onExit}
          className="tactile-btn rounded-full border-[#2B241E]/25 bg-[#FFFDF8] px-7 py-3 text-base font-bold text-[#2B241E]"
        >
          休息一下
        </button>
      </div>
    </div>
  );
}

export function MissionDemoBar({
  demo,
  onReplayDemo,
  onContinue,
}: {
  demo: StepSubmissionResult;
  onReplayDemo: () => void;
  onContinue: () => void;
}): ReactElement {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      {(demo.stars_earned ?? 0) > 0 && (
        <span className="font-bold text-[#7D520A]">坚持玩完一组 +{demo.stars_earned} ⭐</span>
      )}
      <button
        type="button"
        onClick={onReplayDemo}
        className="inline-flex min-h-12 items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#FEF6E0] px-5 font-bold"
      >
        <Volume2 className="size-5" /> 再听示范
      </button>
      <button
        type="button"
        onClick={onContinue}
        className="min-h-12 rounded-full border-2 border-[#225C3E] bg-[#327451] px-6 font-bold text-white"
      >
        {demo.session_completed ? "结束这一组" : "下一题 →"}
      </button>
    </div>
  );
}

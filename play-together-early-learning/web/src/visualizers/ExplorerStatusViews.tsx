import { ArrowLeft, ArrowRight, BookOpen, Check, Lightbulb, RefreshCw, Star, Volume2 } from "lucide-react";
import { useEffect, useRef } from "react";
import type { MissionStep, StepSubmissionResult } from "../types/api";
import { ChangeGroupButton } from "./ChangeGroupButton";
import { TokenIllustration } from "./SvgIcons";

interface HeaderProps {
  trackLabel: string;
  steps?: MissionStep[];
  stepIdx: number;
  resumed?: boolean;
  availableStars: number;
  earned: number;
  busy: boolean;
  onExit: () => void;
  onRestartNew: () => void;
}

export function MissionHeaderBar({
  trackLabel, steps, stepIdx, resumed, availableStars, earned, busy, onExit, onRestartNew,
}: HeaderProps) {
  return (
    <header className="paper-card rounded-3xl px-3 py-2 sm:px-5 sm:py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-1">
        <button type="button" onClick={onExit} aria-label={`返回工坊，离开${trackLabel}`}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 font-extrabold hover:bg-[#F3EAD8]">
          <ArrowLeft className="size-5" /> {trackLabel}
        </button>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF1CB] px-3 py-1.5 text-sm font-extrabold text-[#754A09]">
          <Star className="size-4 fill-[#E8AC25]" aria-hidden="true" /> 星罐 {availableStars}
          {earned > 0 && <span className="text-xs">（这次 +{earned}）</span>}
        </span>
      </div>
      {steps && steps.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-2 border-t border-[#68594B]/10 pt-1.5">
          <div className="flex min-h-11 grow items-center justify-between gap-2">
            <span className="text-sm font-bold text-[#68594B]">
              {resumed && <span className="mr-2 text-[#225C3E]">接着玩</span>}
              第 {stepIdx + 1} / {steps.length} 题
            </span>
            <ol aria-label="本组进度" className="flex items-center gap-1.5 sm:gap-3">
              {steps.map((step, i) => {
                const current = i === stepIdx;
                const guided = step.outcome === "guided";
                const status = guided ? "看示范" : step.completed ? "已完成" : current ? "正在玩" : "未开始";
                const color = guided ? "bg-[#DFEDFC] text-[#235783]" : step.completed
                  ? "bg-[#327451] text-white" : current ? "bg-[#F6D58E]" : "bg-[#F3EAD8] text-[#68594B]";
                return (
                  <li key={step.step_id} aria-current={current ? "step" : undefined}
                    className={`grid size-7 place-items-center rounded-full text-sm font-bold sm:size-8 ${color} ${current ? "ring-2 ring-[#68594B] ring-offset-2" : ""}`}>
                    <span className="sr-only">第 {i + 1} 题，{status}</span>
                    <span aria-hidden="true">{guided ? <BookOpen className="size-4" /> : step.completed ? <Check className="size-4" /> : i + 1}</span>
                  </li>
                );
              })}
            </ol>
          </div>
          {resumed && <ChangeGroupButton disabled={busy} onChange={onRestartNew} />}
        </div>
      )}
    </header>
  );
}

interface CoachProps {
  caption: string;
  speaking: boolean;
  feedback: StepSubmissionResult | null;
  onQuestion: () => void;
  onFeedback: () => void;
  onContinue: () => void;
  onRetry?: () => void;
}

export function MissionCoach({ caption, speaking, feedback, onQuestion, onFeedback, onContinue, onRetry }: CoachProps) {
  const demo = feedback?.step_completed && !feedback.correct;
  const prompt = useRef<HTMLButtonElement>(null);
  const forward = useRef<HTMLButtonElement>(null);
  const retry = useRef<HTMLButtonElement>(null);
  const retryNeeded = !!onRetry;
  useEffect(() => {
    if (retryNeeded) retry.current?.focus({ preventScroll: true });
    else if (demo) forward.current?.focus({ preventScroll: true });
    else prompt.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [demo, retryNeeded]);

  return (
    <section className="paper-card overflow-hidden rounded-3xl">
      <div className="flex items-center gap-3 px-3 py-3 sm:gap-4 sm:px-5">
        <span className="hidden sm:block"><TokenIllustration iconKey="rabbit" size={54} /></span>
        <p className="min-w-0 flex-1 text-base font-bold leading-relaxed sm:text-xl">{caption}</p>
        <button type="button" ref={prompt} aria-label="听题，再听一遍题目" onClick={onQuestion}
          className={`tactile-btn inline-flex min-h-12 shrink-0 items-center gap-1 rounded-full border-[#A47523] px-3 font-extrabold ${speaking ? "bg-[#FFEAB6]" : "bg-[#F6D58E]"}`}>
          <Volume2 className="size-5" /><span className="text-sm">听题</span>
        </button>
      </div>
      {onRetry ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 bg-[#FFF1E5] px-4 py-2 text-[#853F21]">
          <span className="text-sm font-bold">刚才没收到结果，可以再送一次。</span>
          <button type="button" ref={retry} onClick={onRetry} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 font-bold">
            <RefreshCw className="size-4" /> 重新提交
          </button>
        </div>
      ) : feedback && (
        <div className={`flex flex-wrap items-center gap-2 px-3 py-2 sm:px-5 ${feedback.correct ? "bg-[#E7F5E9]" : "bg-[#E9F3FD]"}`}>
          <p role="status" className="flex grow basis-64 items-start gap-2 text-base font-bold leading-relaxed">
            {feedback.correct ? <Check className="mt-0.5 size-5 shrink-0 text-[#225C3E]" /> : <Lightbulb className="mt-0.5 size-5 shrink-0 text-[#235783]" />}
            {feedback.coach_feedback_zh}
          </p>
          {!feedback.correct && (
            <button type="button" onClick={onFeedback}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#235783]/30 bg-white px-3 text-sm font-bold text-[#235783]">
              <Volume2 className="size-4" /> {demo ? "再听示范" : "听提示"}
            </button>
          )}
          {demo && (
            <button type="button" ref={forward} onClick={onContinue}
              className="inline-flex min-h-12 items-center gap-1 rounded-full bg-[#327451] px-4 font-bold text-white">
              {feedback.session_completed ? "结束这一组" : "下一题"} <ArrowRight className="size-4" />
            </button>
          )}
        </div>
      )}
    </section>
  );
}

import { ArrowLeft, RefreshCw, Sparkles, Star, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import {
  speakSequence,
  speakText,
  stopSpeaking,
  subscribeSpeaking,
} from "../speech/speechBridge";
import {
  playFanfare,
  playGentleNudge,
  playSuccessChime,
  playTapPop,
} from "../speech/soundEffects";
import { useChildStars } from "../services/useChildStars";
import type {
  ChildProfile,
  ChildStarSummary,
  MissionSession,
  ParentReport,
} from "../types/api";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { EnglishActivityBoard } from "../visualizers/EnglishPlayground";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { BuggyRobotBoard, MathProblemBoard } from "../visualizers/MathPlayground";
import { TokenIllustration } from "../visualizers/SvgIcons";

interface Props {
  child: ChildProfile;
  track: "math" | "english";
  starSummary?: ChildStarSummary | null;
  onExit: () => void;
  onOpenDrawingBook: () => void;
}

const TRACK_LABELS: Record<"math" | "english", string> = {
  math: "数学思维专训",
  english: "英语听说拼读专训",
};

function englishStepStyle(kind: string): string {
  if (kind === "cvc_blend") return "phonics_clear";
  if (kind === "micro_story") return "story_en";
  return "auto";
}

export function SisterExplorerView({
  child,
  track,
  starSummary,
  onExit,
  onOpenDrawingBook,
}: Props): ReactElement {
  const [session, setSession] = useState<MissionSession | null>(null);
  const [reloadReq, setReloadReq] = useState<{ seq: number; resume: boolean }>({
    seq: 0,
    resume: true,
  });
  const [stepIdx, setStepIdx] = useState(0);
  const [attemptNum, setAttemptNum] = useState(1);
  const [coachMsg, setCoachMsg] = useState("准备好了吗？点喇叭听题目，开启今天的森林小探险！");
  const [submitting, setSubmitting] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState<"idle" | "correct" | "retry">("idle");
  const starState = useChildStars(child.id, starSummary);
  const [speaking, setSpeaking] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [finishedReport, setFinishedReport] = useState<ParentReport | null>(null);
  const mountedRef = useRef(true);
  const runTokenRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  const clearPendingTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    mountedRef.current = true;
    const unsub = subscribeSpeaking(setSpeaking);
    return () => {
      mountedRef.current = false;
      runTokenRef.current += 1;
      clearPendingTimers();
      unsub();
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    runTokenRef.current += 1;
    clearPendingTimers();
    setSession(null);
    setLoadError("");
    setFinishedReport(null);
    setStepIdx(0);
    setSubmitting(false);
    setFeedbackStatus("idle");
    apiClient
      .startSession(child.id, track, reloadReq.resume)
      .then((sess) => {
        if (!cancelled) {
          setSession(sess);
          setStepIdx(Math.min(sess.current_step_idx ?? 0, Math.max(0, sess.steps.length - 1)));
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "关卡加载失败，请检查网络后重试");
      });
    return () => { cancelled = true; };
  }, [child.id, track, reloadReq]);

  const currentStep = session?.steps[stepIdx] ?? null;
  const activeStepKey = session && currentStep ? `${session.session_id}:${currentStep.step_id}` : "";

  // Auto-read prompt when step changes
  useEffect(() => {
    if (!currentStep) return;
    setAttemptNum(1);
    setFeedbackStatus("idle");
    if (currentStep.kind === "math" && currentStep.math_problem) {
      setCoachMsg(currentStep.math_problem.prompt_zh);
      void speakText(currentStep.math_problem.prompt_zh, "zh-CN");
    } else if (currentStep.kind === "buggy_robot" && currentStep.buggy_robot) {
      setCoachMsg(currentStep.buggy_robot.intro_voice_zh);
      void speakText(currentStep.buggy_robot.intro_voice_zh, "zh-CN");
    } else if (currentStep.kind === "english" && currentStep.english_activity) {
      setCoachMsg(currentStep.english_activity.coach_intro_zh);
      void speakText(currentStep.english_activity.spoken_english, "en-US", {
        style: englishStepStyle(currentStep.english_activity.kind),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStepKey]);

  const handleAnswer = async (answer: string) => {
    if (!session || !currentStep || submitting) return;
    const myToken = runTokenRef.current;
    setSubmitting(true);
    setFeedbackStatus("idle");
    try {
      const res = await apiClient.submitStep(
        session.session_id,
        currentStep.step_id,
        answer,
        attemptNum,
      );
      if (!mountedRef.current || runTokenRef.current !== myToken) return;
      setCoachMsg(res.coach_feedback_zh);
      setFeedbackStatus(res.correct ? "correct" : "retry");
      if (res.correct) {
        starState.applyServerEarned(res.stars_earned ?? 0);
        if (res.session_completed) {
          playFanfare();
        } else {
          playSuccessChime();
        }
      } else {
        playGentleNudge();
      }
      // Atomic single-epoch sequence so interrupting replay never leaks stale praise into the next step
      const speechItems: Array<{ text: string; lang: "en-US" | "zh-CN" }> = [];
      if (res.correct && res.spoken_english_replay) {
        speechItems.push({ text: res.spoken_english_replay, lang: "en-US" });
      }
      if (res.coach_feedback_zh) {
        speechItems.push({ text: res.coach_feedback_zh, lang: "zh-CN" });
      }
      const speechDone =
        speechItems.length > 0 ? speakSequence(speechItems) : Promise.resolve(true);

      if (res.session_completed) {
        setFinishedReport(res.parent_report);
      } else if (res.step_completed) {
        await Promise.race([
          speechDone,
          new Promise<void>((resolve) => {
            timersRef.current.push(window.setTimeout(resolve, 3600));
          }),
        ]);
        if (!mountedRef.current || runTokenRef.current !== myToken) return;
        await new Promise<void>((resolve) => {
          timersRef.current.push(window.setTimeout(resolve, 260));
        });
        if (mountedRef.current && runTokenRef.current === myToken) {
          setStepIdx((prev) => Math.min(prev + 1, session.steps.length - 1));
        }
      } else {
        setAttemptNum((prev) => prev + 1);
      }
    } catch (err: unknown) {
      if (!mountedRef.current || runTokenRef.current !== myToken) return;
      setFeedbackStatus("retry");
      setCoachMsg(err instanceof Error ? `${err.message}，请再点一次试试！` : "网络开小差啦，再点一次试试哦！");
    } finally {
      if (mountedRef.current && runTokenRef.current === myToken) {
        setSubmitting(false);
      }
    }
  };

  if (finishedReport) {
    return (
      <div className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-6 px-6 py-10 text-center">
        <CelebrationBurst burstKey={starState.burstKey} />
        <div className="animate-float-slow">
          <TokenIllustration iconKey="trophy_crown" size={124} />
        </div>
        <div className="inline-flex items-center gap-2 rounded-full bg-[#FEF6E0] px-5 py-2 text-base font-extrabold text-[#7D520A]">
          <Sparkles className="h-5 w-5 text-[#D89216]" /> {TRACK_LABELS[track]}圆满通关！
        </div>
        <h1 className="text-2xl font-extrabold text-[#2B241E] sm:text-3xl">
          {finishedReport.summary_headline}
        </h1>

        <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
          <button type="button" onClick={() => setReloadReq((r) => ({ seq: r.seq + 1, resume: false }))} className="tactile-btn rounded-full border-[#225C3E] bg-[#388660] px-7 py-3 text-base font-extrabold text-white">
            再练一组{TRACK_LABELS[track]}
          </button>
          <button type="button" onClick={onOpenDrawingBook} className="tactile-btn rounded-full border-[#2B241E] bg-[#F6D58E] px-7 py-3 text-base font-extrabold text-[#2B241E]">
            去玩神笔魔法绘画本 →
          </button>
          <button type="button" onClick={onExit} className="tactile-btn rounded-full border-[#2B241E]/25 bg-[#FFFDF8] px-7 py-3 text-base font-bold text-[#2B241E]">
            返回分科工坊
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-6 px-4 py-6 sm:px-8">
      <CelebrationBurst burstKey={starState.burstKey} />
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#2B241E]/15 bg-[#FFFDF8] px-5 py-3.5">
        <button
          type="button"
          onClick={() => {
            playTapPop();
            onExit();
          }}
          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold text-[#68594B] hover:bg-[#F3EAD8]"
        >
          <ArrowLeft className="h-4 w-4" /> 分科工坊（{TRACK_LABELS[track]}）
        </button>

        {session && (
          <div className="flex items-center gap-2">
            {session.steps.map((s, idx) => (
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
          {session?.resumed && (
            <button type="button" onClick={() => setReloadReq((r) => ({ seq: r.seq + 1, resume: false }))} className="inline-flex items-center gap-1 rounded-full border border-[#388660]/35 bg-[#EDF9F2] px-2.5 py-1 text-xs font-extrabold text-[#225C3E] hover:bg-[#DDF2E5]">
              <RefreshCw className="h-3 w-3" /> 已续学 · 换新题
            </button>
          )}
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF6E0] px-3 py-1 text-xs font-extrabold text-[#7D520A]">
            <Star className="h-3.5 w-3.5 fill-[#D89216] text-[#D89216]" /> 星罐 {starState.availableStars}{starState.sessionStars > 0 ? ` (+${starState.sessionStars})` : ""}
          </span>
        </div>
      </header>

      <section className="flex items-center justify-between gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] px-6 py-4 shadow-[0_6px_18px_rgba(43,36,30,0.06)]">
        <div className="flex items-center gap-4">
          <TokenIllustration iconKey={child.mode === "director" ? "dino" : "rabbit"} size={54} />
          <p className="text-lg font-bold leading-snug text-[#2B241E] sm:text-xl">{coachMsg}</p>
        </div>
        <button
          type="button"
          aria-label="再听一遍题目"
          onClick={() => {
            if (currentStep?.kind === "english" && currentStep.english_activity) {
              void speakText(currentStep.english_activity.spoken_english, "en-US", {
                style: englishStepStyle(currentStep.english_activity.kind),
              });
            } else {
              void speakText(coachMsg, "zh-CN");
            }
          }}
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#2B241E] transition hover:scale-105 ${
            speaking ? "animate-pulse bg-[#388660] text-white" : "bg-[#F6D58E] text-[#2B241E]"
          }`}
        >
          <Volume2 className="h-6 w-6" />
        </button>
      </section>

      <main className="flex flex-1 flex-col items-center justify-center rounded-3xl border-2 border-[#2B241E]/15 bg-[#FFFDF8]/80 p-6 sm:p-8">
        {loadError ? (
          <InlineRetryCard
            message={loadError}
            onRetry={() => setReloadReq((r) => ({ seq: r.seq + 1, resume: true }))}
            retryLabel="重新加载今日关卡"
          />
        ) : !currentStep ? (
          <p className="text-lg font-bold text-[#68594B]">正在布置今日关卡...</p>
        ) : currentStep.kind === "math" && currentStep.math_problem ? (
          <MathProblemBoard
            key={currentStep.step_id}
            problem={currentStep.math_problem}
            disabled={submitting}
            feedbackStatus={feedbackStatus}
            onSubmitAnswer={(ans) => void handleAnswer(ans)}
          />
        ) : currentStep.kind === "buggy_robot" && currentStep.buggy_robot ? (
          <BuggyRobotBoard
            key={currentStep.step_id}
            buggy={currentStep.buggy_robot}
            disabled={submitting}
            feedbackStatus={feedbackStatus}
            onSelectStep={(idxStr) => void handleAnswer(idxStr)}
          />
        ) : currentStep.kind === "english" && currentStep.english_activity ? (
          <EnglishActivityBoard
            key={currentStep.step_id}
            activity={currentStep.english_activity}
            disabled={submitting}
            feedbackStatus={feedbackStatus}
            onComplete={(ans) => void handleAnswer(ans)}
          />
        ) : null}
      </main>
    </div>
  );
}

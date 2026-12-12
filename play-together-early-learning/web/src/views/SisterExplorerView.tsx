import { Volume2 } from "lucide-react";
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
  StepSubmissionResult,
} from "../types/api";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { EnglishActivityBoard } from "../visualizers/EnglishPlayground";
import {
  MissionDemoBar,
  MissionFinishedCard,
  MissionHeaderBar,
} from "../visualizers/ExplorerStatusViews";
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
  math: "数学探险",
  english: "英语探险",
};

function englishStepStyle(kind: string): string {
  if (kind === "cvc_blend") return "phonics_clear";
  if (kind === "micro_story") return "story_en";
  return "auto";
}

function replayDemo(result: StepSubmissionResult) {
  return speakSequence([
    { text: result.coach_feedback_zh, lang: "zh-CN" },
    { text: result.spoken_english_replay, lang: "en-US" },
  ]);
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
  const [feedbackStatus, setFeedbackStatus] = useState<"idle" | "correct" | "retry" | "guided">("idle");
  const starState = useChildStars(child.id, starSummary);
  const [speaking, setSpeaking] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [finished, setFinished] = useState(false);
  const [demo, setDemo] = useState<StepSubmissionResult | null>(null);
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
    stopSpeaking();
    setDemo(null);
    setFinished(false);
    setCoachMsg("点喇叭可以再听一遍。");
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
    setAttemptNum((currentStep.attempt_count ?? 0) + 1);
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
    if (!session || !currentStep || submitting || demo) return;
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
      const guided = res.step_completed && !res.correct;
      setFeedbackStatus(guided ? "guided" : res.correct ? "correct" : "retry");
      starState.applyServerEarned(res.stars_earned ?? 0);
      if (guided) {
        setDemo(res);
        void replayDemo(res);
        return;
      }
      if (res.correct) {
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
        setFinished(true);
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

  if (finished) {
    return (
      <MissionFinishedCard
        trackLabel={TRACK_LABELS[track]}
        burstKey={starState.burstKey}
        onReplayNew={() => setReloadReq((r) => ({ seq: r.seq + 1, resume: false }))}
        onOpenDrawingBook={onOpenDrawingBook}
        onExit={onExit}
      />
    );
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-6 px-4 py-6 sm:px-8">
      <CelebrationBurst burstKey={starState.burstKey} />
      <MissionHeaderBar
        trackLabel={TRACK_LABELS[track]}
        steps={session?.steps}
        stepIdx={stepIdx}
        resumed={session?.resumed}
        availableStars={starState.availableStars}
        sessionStars={starState.sessionStars}
        onExit={() => {
          playTapPop();
          onExit();
        }}
        onRestartNew={() => setReloadReq((r) => ({ seq: r.seq + 1, resume: false }))}
      />

      <section className="flex items-center justify-between gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] px-6 py-4 shadow-[0_6px_18px_rgba(43,36,30,0.06)]">
        <div className="flex items-center gap-4">
          <TokenIllustration iconKey={child.mode === "director" ? "dino" : "rabbit"} size={54} />
          <p role="status" className="text-lg font-bold leading-snug text-[#2B241E] sm:text-xl">{coachMsg}</p>
        </div>
        <button
          type="button"
          aria-label={demo ? "再听示范" : "再听一遍题目"}
          onClick={() => {
            if (demo) {
              void replayDemo(demo);
            } else if (currentStep?.kind === "english" && currentStep.english_activity) {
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

      {demo && (
        <MissionDemoBar
          demo={demo}
          onReplayDemo={() => void replayDemo(demo)}
          onContinue={() => {
            stopSpeaking();
            setDemo(null);
            if (demo.session_completed) setFinished(true);
            else setStepIdx((idx) => idx + 1);
          }}
        />
      )}

      <main className="flex flex-1 flex-col items-center justify-center rounded-3xl border-2 border-[#2B241E]/15 bg-[#FFFDF8]/80 p-2.5 sm:p-8">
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
            disabled={submitting || !!demo}
            feedbackStatus={feedbackStatus}
            onSubmitAnswer={(ans) => void handleAnswer(ans)}
          />
        ) : currentStep.kind === "buggy_robot" && currentStep.buggy_robot ? (
          <BuggyRobotBoard
            key={currentStep.step_id}
            buggy={currentStep.buggy_robot}
            disabled={submitting || !!demo}
            feedbackStatus={feedbackStatus}
            onSelectStep={(idxStr) => void handleAnswer(idxStr)}
          />
        ) : currentStep.kind === "english" && currentStep.english_activity ? (
          <EnglishActivityBoard
            key={currentStep.step_id}
            activity={currentStep.english_activity}
            disabled={submitting || !!demo}
            feedbackStatus={feedbackStatus}
            onComplete={(ans) => void handleAnswer(ans)}
          />
        ) : null}
      </main>
    </div>
  );
}

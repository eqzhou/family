import { type ReactElement, useEffect, useRef, useState } from "react";
import { feedbackAudio, getQuestion, withCompletedStep } from "../services/missionUi";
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
  MissionCoach,
  MissionHeaderBar,
} from "../visualizers/ExplorerStatusViews";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { BuggyRobotBoard, MathProblemBoard } from "../visualizers/MathPlayground";
import { MissionRecap } from "../visualizers/MissionRecap";

interface Props {
  child: ChildProfile;
  track: "math" | "english";
  starSummary?: ChildStarSummary | null;
  onExit: () => void;
  onOpenDrawingBook?: () => void;
}

const TRACK_LABELS: Record<"math" | "english", string> = {
  math: "数学探险",
  english: "英语探险",
};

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
  const [feedback, setFeedback] = useState<StepSubmissionResult | null>(null);
  const [pendingAnswer, setPendingAnswer] = useState<string | null>(null);
  const [earned, setEarned] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const demo = feedback?.step_completed && !feedback.correct;
  const feedbackStatus = demo ? "guided" : feedback?.correct ? "correct" : feedback ? "retry" : "idle";
  const starState = useChildStars(child.id, starSummary);
  const [speaking, setSpeaking] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [finished, setFinished] = useState(false);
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
    setFeedback(null);
    setPendingAnswer(null);
    setEarned(0);
    setFinished(false);
    setStepIdx(0);
    setSubmitting(false);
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

  const question = currentStep ? getQuestion(currentStep) : null;
  const playQuestion = () => {
    if (!question) return;
    const { text, lang, style } = question.audio;
    void speakText(text, lang, { style });
  };

  useEffect(() => {
    if (!currentStep) return;
    setAttemptNum((currentStep.attempt_count ?? 0) + 1);
    setFeedback(null);
    setPendingAnswer(null);
    playQuestion();
    // Updating the result on the current step must not interrupt the spoken hint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStepKey]);

  const handleAnswer = async (answer: string) => {
    if (!session || !currentStep || submitting || demo) return;
    const myToken = runTokenRef.current;
    setSubmitting(true);
    setPendingAnswer(null);
    setFeedback(null);
    try {
      const res = await apiClient.submitStep(
        session.session_id,
        currentStep.step_id,
        answer,
        attemptNum,
      );
      if (!mountedRef.current || runTokenRef.current !== myToken) return;
      setFeedback(res);
      if (res.step_completed) {
        setSession({ ...session, steps: withCompletedStep(session.steps, stepIdx, res.correct) });
      }
      const delta = res.stars_earned ?? 0;
      starState.applyServerEarned(delta);
      setEarned((previous) => previous + delta);
      if (res.step_completed && !res.correct) {
        void speakSequence(feedbackAudio(res));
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
      const speechDone = speakSequence(feedbackAudio(res));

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
    } catch {
      if (!mountedRef.current || runTokenRef.current !== myToken) return;
      setPendingAnswer(answer);
    } finally {
      if (mountedRef.current && runTokenRef.current === myToken) {
        setSubmitting(false);
      }
    }
  };

  if (finished && session) {
    return (
      <MissionRecap
        trackLabel={TRACK_LABELS[track]}
        steps={session.steps}
        earned={earned}
        onReplayNew={() => setReloadReq((r) => ({ seq: r.seq + 1, resume: false }))}
        onOpenDrawingBook={onOpenDrawingBook}
        onExit={onExit}
      />
    );
  }

  return (
    <div className="mx-auto flex min-h-svh max-w-4xl flex-col gap-3 px-3 py-3 sm:gap-5 sm:px-8 sm:py-5">
      <CelebrationBurst burstKey={starState.burstKey} />
      <MissionHeaderBar
        trackLabel={TRACK_LABELS[track]}
        steps={session?.steps}
        stepIdx={stepIdx}
        resumed={session?.resumed}
        availableStars={starState.availableStars}
        earned={earned}
        busy={submitting || !!demo || pendingAnswer !== null}
        onExit={() => {
          playTapPop();
          onExit();
        }}
        onRestartNew={() => setReloadReq((r) => ({ seq: r.seq + 1, resume: false }))}
      />

      {question && (
        <MissionCoach
          key={activeStepKey}
          caption={question.caption}
          speaking={speaking}
          feedback={feedback}
          onQuestion={playQuestion}
          onFeedback={() => { if (feedback) void speakSequence(feedbackAudio(feedback)); }}
          onRetry={pendingAnswer === null ? undefined : () => void handleAnswer(pendingAnswer)}
          onContinue={() => {
            stopSpeaking();
            setFeedback(null);
            if (feedback?.session_completed) setFinished(true);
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
            disabled={submitting || !!demo || pendingAnswer !== null}
            feedbackStatus={feedbackStatus}
            onSubmitAnswer={(ans) => void handleAnswer(ans)}
          />
        ) : currentStep.kind === "buggy_robot" && currentStep.buggy_robot ? (
          <BuggyRobotBoard
            key={currentStep.step_id}
            buggy={currentStep.buggy_robot}
            disabled={submitting || !!demo || pendingAnswer !== null}
            feedbackStatus={feedbackStatus}
            onSelectStep={(idxStr) => void handleAnswer(idxStr)}
          />
        ) : currentStep.kind === "english" && currentStep.english_activity ? (
          <EnglishActivityBoard
            key={currentStep.step_id}
            activity={currentStep.english_activity}
            disabled={submitting || !!demo || pendingAnswer !== null}
            feedbackStatus={feedbackStatus}
            onComplete={(ans) => void handleAnswer(ans)}
          />
        ) : null}
      </main>
    </div>
  );
}

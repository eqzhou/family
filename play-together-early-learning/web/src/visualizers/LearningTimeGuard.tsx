import { Clock, Eye, Sparkles } from "lucide-react";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import { apiClient, setLockedGateHandler } from "../services/apiClient";
import { isWindDownGate } from "../services/missionUi";
import { useCountdown } from "../services/useCountdown";
import { useChildHeartbeat } from "../services/useChildHeartbeat";
import { playSuccessChime, playTapPop } from "../speech/soundEffects";
import { speakText, stopSpeaking } from "../speech/speechBridge";
import type { HeartbeatSource } from "../types/api";

interface Props {
  childId: string;
  source: HeartbeatSource;
  exemptTimeLock?: boolean;
  onBack: () => void;
  children: ReactElement;
}

const GRACE_SECONDS = 90;
const EYE_EXERCISE_SECONDS = 20;

export function LearningTimeGuard({
  childId,
  source,
  exemptTimeLock = false,
  onBack,
  children,
}: Props): ReactElement {
  const { gate, locked, errorMessage, updateGate } = useChildHeartbeat(
    exemptTimeLock ? null : childId,
    source,
  );
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [unlockError, setUnlockError] = useState("");
  const [graceUsed, setGraceUsed] = useState(false);
  const [graceLeftSec, startGrace] = useCountdown();
  const [hadActivePlay, setHadActivePlay] = useState(false);
  const [eyeRestLeftSec, startEyeRest] = useCountdown();
  const [eyeRestStarted, setEyeRestStarted] = useState(false);

  useEffect(() => {
    setGraceUsed(false);
    startGrace(0);
    setHadActivePlay(false);
    startEyeRest(0);
    setEyeRestStarted(false);
    setPin("");
    setUnlockError("");
  }, [childId, startGrace, startEyeRest]);

  useEffect(() => {
    if (gate && !gate.locked) setHadActivePlay(true);
  }, [gate]);

  useEffect(() => {
    if (exemptTimeLock) return;
    setLockedGateHandler(updateGate);
    return () => setLockedGateHandler(null);
  }, [exemptTimeLock, updateGate]);

  const effectiveLocked = exemptTimeLock ? false : locked;
  const inGrace = effectiveLocked && graceLeftSec > 0;
  const showLockModal = effectiveLocked && !inGrace;

  useEffect(() => {
    if (showLockModal) {
      stopSpeaking();
      return;
    }
    startEyeRest(0);
    setEyeRestStarted(false);
    setPin("");
    setUnlockError("");
  }, [showLockModal, startEyeRest]);

  const unlock = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setUnlockError("");
    try {
      const result = await apiClient.unlockBonusTime(childId, pin);
      if (!result.unlocked) throw new Error("解锁未成功，请确认家长 PIN");
      stopSpeaking();
      updateGate(result.time_gate);
      setPin("");
      setGraceUsed(false);
      startGrace(0);
    } catch (error: unknown) {
      setUnlockError(error instanceof Error ? error.message : "解锁失败，请稍后重试");
    } finally {
      setBusy(false);
    }
  };

  const eyeRestDone = eyeRestStarted && eyeRestLeftSec === 0;
  useEffect(() => {
    if (eyeRestDone && showLockModal) playSuccessChime();
  }, [eyeRestDone, showLockModal]);
  const windDown = !effectiveLocked && isWindDownGate(gate);

  if (exemptTimeLock) {
    return children;
  }

  return (
    <>
      {errorMessage && (
        <p role="status" className="no-print mx-auto max-w-4xl px-4 py-2 text-sm text-[#B84A24]">
          学习计时暂未同步：{errorMessage}
        </p>
      )}
      {(windDown || inGrace) && (
        <div
          role="status"
          className="no-print mx-auto mt-2 flex max-w-4xl items-center justify-center gap-2 rounded-2xl border border-[#D89216]/40 bg-[#FEF6E0] px-4 py-2 text-xs font-extrabold text-[#7D520A] sm:text-sm"
        >
          <Clock className="h-4 w-4 shrink-0 text-[#D89216]" />
          <span>
            {inGrace
              ? `温和收尾中（剩余 ${graceLeftSec} 秒）：把当前这一步/这一页收好尾就去休息小眼睛吧～`
              : gate?.message}
          </span>
        </div>
      )}
      {showLockModal && (
        <section
          role="dialog"
          aria-modal="true"
          aria-label="护眼休息"
          className="mx-auto my-10 flex max-w-md flex-col gap-4 rounded-3xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] p-6 sm:p-7"
        >
          <h1 className="text-xl font-extrabold text-[#2B241E]">🌿 让小眼睛休息一下吧</h1>
          <p className="text-sm font-semibold leading-relaxed text-[#43372C]">
            {gate?.message || "今日学习时间已到，看看远处，和家人一起休息一下。"}
          </p>

          {hadActivePlay && !graceUsed && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                playTapPop();
                stopSpeaking();
                setGraceUsed(true);
                startGrace(GRACE_SECONDS);
              }}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border-2 border-[#D89216] bg-[#FEF6E0] px-4 py-2.5 text-sm font-extrabold text-[#7D520A] hover:bg-[#FCE8B2]"
            >
              <Clock className="h-4 w-4" /> 先把当前这一步收好尾（90 秒缓冲）
            </button>
          )}

          <div className="rounded-2xl border border-[#388660]/30 bg-[#F4FBF7] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#225C3E]">
                <Eye className="h-4 w-4" /> 20 秒森林远眺护眼操
              </span>
              {eyeRestDone && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#DDF2E5] px-2.5 py-0.5 text-xs font-extrabold text-[#225C3E]">
                  <Sparkles className="h-3 w-3" /> 小眼睛真舒服
                </span>
              )}
            </div>
            <p className="mt-1 text-xs font-semibold leading-relaxed text-[#43372C]">
              走到窗边看看远处绿树或天空，轻轻眨眨眼 5 下，让睫状肌放松。
            </p>
            <button
              type="button"
              disabled={eyeRestLeftSec > 0}
              onClick={() => {
                playTapPop();
                setEyeRestStarted(true);
                startEyeRest(EYE_EXERCISE_SECONDS);
                void speakText(
                  "小眼睛真棒，现在慢慢眨眨眼，看向窗外远远的地方，放松二十秒吧。",
                  "zh-CN",
                  { style: "story_zh" },
                );
              }}
              className="mt-2.5 inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-[#388660] px-3.5 py-2 text-xs font-extrabold text-white disabled:opacity-75"
            >
              {eyeRestLeftSec > 0
                ? `正在远眺放松… ${eyeRestLeftSec} 秒`
                : eyeRestDone
                  ? "再做一次 20 秒远眺"
                  : "开始 20 秒远眺倒计时"}
            </button>
          </div>

          <p className="text-xs font-semibold text-[#68594B]">
            家长可输入 PIN 延长 5 分钟，或带孩子返回工坊做线下亲子活动。
          </p>
          <form onSubmit={(event) => void unlock(event)} className="flex flex-wrap gap-2">
            <input
              type="password"
              aria-label="家长解锁 PIN"
              autoComplete="off"
              required
              value={pin}
              onChange={(event) => setPin(event.target.value)}
              className="min-w-0 flex-1 rounded-xl border border-[#2B241E]/25 bg-white p-2"
            />
            <button
              disabled={busy}
              className="rounded-xl bg-[#388660] px-4 py-2 text-sm font-bold text-white"
            >
              {busy ? "解锁中…" : "家长解锁"}
            </button>
          </form>
          {unlockError && (
            <p role="alert" className="text-sm font-bold text-[#B84A24]">
              {unlockError}
            </p>
          )}
          <button
            type="button"
            onClick={onBack}
            className="min-h-11 rounded-xl border border-[#2B241E]/25 bg-white p-2 font-bold text-[#2B241E] hover:bg-[#FAF6EE]"
          >
            返回工坊休息
          </button>
        </section>
      )}
      <div
        inert={showLockModal ? true : undefined}
        aria-hidden={showLockModal ? true : undefined}
        className={showLockModal ? "hidden" : undefined}
      >
        {children}
      </div>
    </>
  );
}

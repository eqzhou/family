import { CheckCircle2, ChevronRight, Compass, MoonStar, RefreshCw, Square, Star, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import type { StudioChoice } from "../data/studioCatalog";
import { apiClient, AuthRequiredError } from "../services/apiClient";
import { presentAdventure } from "../services/hubActivities";
import { playTapPop } from "../speech/soundEffects";
import { getSpeechEpoch, speakText, stopSpeaking } from "../speech/speechBridge";
import type { DailyPlanDTO, ResumeCursor } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  childId: string;
  childName: string;
  hiddenStudios?: string[];
  onOpenStep: (studio: StudioChoice, cursor?: ResumeCursor) => void;
  onGrandSlamAwarded?: () => void;
}

const palettes = {
  math: "bg-[#FFF0C9] text-[#814C12]",
  english: "bg-[#DFEFFC] text-[#23567E]",
  whole_child: "bg-[#EDE6FF] text-[#60468D]",
};

export function DailyAdventureCard({
  childId, childName, hiddenStudios = [], onOpenStep, onGrandSlamAwarded,
}: Props): ReactElement | null {
  const [plan, setPlan] = useState<DailyPlanDTO | null>(null);
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceFailed, setVoiceFailed] = useState(false);
  const speechId = useRef<symbol | null>(null);
  const grandSlam = useRef(onGrandSlamAwarded);
  grandSlam.current = onGrandSlamAwarded;

  useEffect(() => {
    let active = true;
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      setFailed(false);
      try {
        const data = await apiClient.getDailyPlan(childId);
        if (!active) return;
        if (data.child_id !== childId) throw new Error("探险计划与孩子不匹配");
        setPlan(data);
        if (data.bonus_awarded_now) grandSlam.current?.();
      } catch (err: unknown) {
        if (active && !(err instanceof AuthRequiredError)) setFailed(true);
      } finally {
        pending = false;
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    void refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [childId, retry]);

  useEffect(() => {
    setSpeaking(false);
    setVoiceFailed(false);
    return () => {
      if (speechId.current) {
        speechId.current = null;
        stopSpeaking();
      }
    };
  }, [childId]);

  const currentPlan = plan && plan.child_id === childId ? plan : null;
  if (!currentPlan) {
    if (failed) {
      return (
        <section role="status" className="paper-card flex flex-wrap items-center justify-between gap-2 rounded-3xl p-4 text-sm font-bold text-[#68594B]">
          探险清单还没准备好，可以先玩下面的游戏。
          <button type="button" onClick={() => setRetry(n => n + 1)}
            className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#225C3E] px-4 text-white">
            <RefreshCw size={16} /> 再试一次
          </button>
        </section>
      );
    }
    return <section role="status" className="paper-card rounded-3xl p-5 font-bold text-[#68594B]">正在准备小探险…</section>;
  }

  const { steps, done, next, title, hint, reward, speech, night } = presentAdventure(currentPlan, hiddenStudios);
  if (!steps.length && !night) return null;

  const toggleVoice = async () => {
    if (speechId.current) {
      speechId.current = null;
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const id = Symbol();
    speechId.current = id;
    setSpeaking(true);
    setVoiceFailed(false);
    const prevEpoch = getSpeechEpoch();
    try {
      const speechPromise = speakText(`${childName}，${speech}`, "zh-CN", { style: "story_zh" });
      const epoch = getSpeechEpoch();
      const completed = await speechPromise;
      if (!completed && speechId.current === id && epoch !== prevEpoch && getSpeechEpoch() === epoch) {
        setVoiceFailed(true);
      }
    } catch {
      if (speechId.current === id) setVoiceFailed(true);
    } finally {
      if (speechId.current === id) {
        speechId.current = null;
        setSpeaking(false);
      }
    }
  };

  const Icon = night ? MoonStar : next ? Compass : CheckCircle2;
  return (
    <section aria-label={title} className={`paper-card rounded-3xl border p-3.5 sm:p-5 ${night
      ? "border-[#D7CEEE] bg-gradient-to-br from-[#EEE9FB] to-[#FFF9EF] text-[#48396F]"
      : "border-[#C4DCCA] bg-gradient-to-br from-[#E4F4E8] via-[#F5FBF2] to-[#FFF6DC] text-[#20553F]"}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-lg font-extrabold sm:text-xl">
            <Icon aria-hidden size={22} />{title}
          </h2>
          <p className="mt-1 text-sm font-semibold">{hint}</p>
        </div>
        <button type="button" aria-label={speaking ? "停止朗读" : "听听今天可以玩什么"}
          onClick={() => void toggleVoice()}
          className="grid size-12 shrink-0 place-items-center rounded-full bg-white shadow-sm ring-1 ring-black/10 active:scale-95">
          {speaking ? <Square size={18} fill="currentColor" /> : <Volume2 size={23} />}
        </button>
      </div>
      {voiceFailed && <p role="status" className="mt-2 text-sm">声音暂时没能播放，点喇叭再试试。</p>}

      {!night && (
        <div className="mt-3 flex items-center gap-3">
          <div aria-hidden className="flex flex-1 gap-1.5">
            {steps.map(step => <span key={step.step_id} className={`h-2 flex-1 rounded-full ${step.completed ? "bg-[#327451]" : "bg-[#D2E4D6]"}`} />)}
          </div>
          <span aria-live="polite" className="text-sm font-bold tabular-nums">已完成 {done} / {steps.length}</span>
        </div>
      )}

      {steps.length > 0 && (
        <div className="mt-3 grid gap-2 md:grid-flow-col md:auto-cols-fr md:gap-3">
          {steps.map(step => {
            const primary = step === next && !night;
            const tab = step.target_tab?.trim();
            const detail = step.completed && !night
              ? (step.completed_via_zh ? `还可以玩 · ${step.title_zh}` : "今天已完成 · 还可以再玩")
              : night ? "一起听故事" : `约 ${step.estimated_minutes} 分钟`;
            return (
              <button type="button" key={step.step_id}
                onClick={() => {
                  if (!night) playTapPop();
                  onOpenStep(step.target_studio as StudioChoice, tab ? { tab } : undefined);
                }}
                className={`flex min-h-20 min-w-0 items-center gap-3 rounded-2xl border p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 motion-safe:transition motion-safe:active:scale-[0.98] ${primary
                  ? "border-[#286648] bg-[#286648] text-white shadow-sm hover:bg-[#21583D]"
                  : "border-black/10 bg-white/90 text-[#322B23] hover:bg-white"}`}>
                <span aria-hidden className={`grid size-12 shrink-0 place-items-center rounded-2xl ${palettes[step.bucket] ?? palettes.whole_child}`}>
                  <TokenIllustration iconKey={step.icon_key} size={38} />
                </span>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <span className="block text-base font-extrabold leading-snug">{step.completed && step.completed_via_zh && !night ? step.completed_via_zh : step.title_zh}</span>
                  <span className={`mt-1 block text-sm font-semibold ${primary ? "text-[#E0F5DF]" : "text-[#605647]"}`}>
                    {primary && "推荐 · "}{detail}
                  </span>
                </span>
                {step.completed && !night
                  ? <><CheckCircle2 aria-hidden className="shrink-0 text-[#327451]" size={22} /><span className="sr-only">已完成</span></>
                  : <ChevronRight aria-hidden className="shrink-0" size={20} />}
              </button>
            );
          })}
        </div>
      )}
      {reward && !night && (
        <p role="status" className="mt-3 flex items-center justify-center gap-1.5 text-sm font-extrabold text-[#78500E]">
          <Star aria-hidden size={18} className="fill-[#FFD368]" /> {reward}
        </p>
      )}
    </section>
  );
}

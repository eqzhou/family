import { CheckCircle2, MoonStar, Sparkles, Star, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import type { StudioChoice } from "../data/studioCatalog";
import { apiClient } from "../services/apiClient";
import { STUDIO_CHOICES } from "../services/viewHistory";
import { playTapPop } from "../speech/soundEffects";
import { speakText } from "../speech/speechBridge";
import type { DailyPlanDTO, DailyPlanStep, ResumeCursor } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  childId: string;
  childName: string;
  onOpenStep: (studio: StudioChoice, cursor?: ResumeCursor) => void;
  onGrandSlamAwarded?: () => void;
}

export function DailyAdventureCard({
  childId,
  childName,
  onOpenStep,
  onGrandSlamAwarded,
}: Props): ReactElement {
  const [plan, setPlan] = useState<DailyPlanDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState("");
  const grandSlamCbRef = useRef(onGrandSlamAwarded);
  grandSlamCbRef.current = onGrandSlamAwarded;

  const loadPlan = useCallback(async () => {
    setLoading(true);
    setErrMsg("");
    try {
      const data = await apiClient.getDailyPlan(childId);
      setPlan(data);
      if (data.bonus_awarded_now) {
        grandSlamCbRef.current?.();
      }
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "今日探险清单暂未加载成功");
    } finally {
      setLoading(false);
    }
  }, [childId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrMsg("");
    void apiClient
      .getDailyPlan(childId)
      .then((data) => {
        if (!active) return;
        setPlan(data);
        if (data.bonus_awarded_now) {
          grandSlamCbRef.current?.();
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrMsg(err instanceof Error ? err.message : "今日探险清单暂未加载成功");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [childId]);

  const handleOpenStep = (step: DailyPlanStep) => {
    const candidate = step.target_studio as StudioChoice;
    if (!STUDIO_CHOICES.includes(candidate)) return;
    playTapPop();
    const cursor = step.target_tab ? { tab: step.target_tab } : undefined;
    onOpenStep(candidate, cursor);
  };

  const handleSpeakPlan = () => {
    if (!plan) return;
    playTapPop();
    const titles = plan.steps.map((s, idx) => `第${idx + 1}步，${s.title_zh}`).join("；");
    void speakText(
      `${childName}今天的 3 步小探险：${titles}。完成全部 3 步，就能自动领取 3 颗满贯小星星哦！`,
      "zh-CN",
      { style: "story_zh" },
    );
  };

  if (loading && !plan) {
    return (
      <section className="paper-card rounded-3xl border-2 border-[#388660]/25 bg-[#F6FCF8] px-5 py-4 text-sm font-bold text-[#68594B]">
        正在为{childName}准备今日 3 步探险清单...
      </section>
    );
  }

  if (errMsg && !plan) {
    return (
      <section className="paper-card flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 border-[#D96B43]/35 bg-[#FFF5EE] px-5 py-3.5 text-sm font-bold text-[#D96B43]">
        <span>{errMsg}</span>
        <button
          type="button"
          onClick={() => void loadPlan()}
          className="rounded-full border border-[#D96B43]/40 bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#D96B43] hover:bg-[#FFEDE4]"
        >
          重试
        </button>
      </section>
    );
  }

  if (!plan) return <></>;

  const progressPct = Math.round((plan.completed_steps / Math.max(1, plan.total_steps)) * 100);

  return (
    <section
      className={`paper-card rounded-3xl border-2 px-5 py-4 sm:px-6 sm:py-5 ${
        plan.all_completed
          ? "border-[#388660]/55 bg-gradient-to-br from-[#EDF9F2] via-[#FFFDF8] to-[#FEF6E0]"
          : plan.is_bedtime_window
            ? "border-[#6D58B3]/35 bg-gradient-to-br from-[#F2EEFC] via-[#FFFDF8] to-[#FAF6EE]"
            : "border-[#D89216]/40 bg-gradient-to-br from-[#FFF9EA] via-[#FFFDF8] to-[#F3FBF6]"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="inline-flex items-center gap-1.5 text-lg font-extrabold text-[#2B241E]">
              {plan.is_bedtime_window ? (
                <MoonStar className="h-5 w-5 text-[#5A429D]" />
              ) : (
                <Sparkles className="h-5 w-5 text-[#D89216]" />
              )}
              今日 3 步探险清单
            </h2>
            <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-extrabold text-[#2B241E] ring-1 ring-[#2B241E]/12">
              {plan.completed_steps}/{plan.total_steps} 步
            </span>
            {plan.micro_rounds_today > 0 && (
              <span className="rounded-full bg-[#DDF2E5] px-2.5 py-0.5 text-xs font-extrabold text-[#225C3E]">
                今日已完成 {plan.micro_rounds_today} 轮微活动
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                plan.all_completed || plan.bonus_already_claimed
                  ? "bg-[#FEF6E0] text-[#7D520A] ring-1 ring-[#D89216]/40"
                  : "bg-[#F3EAD8] text-[#68594B]"
              }`}
            >
              <Star className="h-3.5 w-3.5 fill-[#D89216] text-[#D89216]" />
              {plan.bonus_awarded_now
                ? `满贯 +${plan.bonus_stars}⭐ 已入账`
                : plan.bonus_already_claimed
                  ? `今日满贯 +${plan.bonus_stars}⭐ 已领`
                  : `全完自动领 +${plan.bonus_stars}⭐`}
            </span>
          </div>
          <p className="mt-1 text-xs font-semibold text-[#68594B] sm:text-sm">{plan.greeting_zh}</p>
        </div>

        <button
          type="button"
          aria-label="播报今日三步探险清单"
          onClick={handleSpeakPlan}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#2B241E]/20 bg-white text-[#2B241E] transition hover:bg-[#F6D58E]"
        >
          <Volume2 className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/90 ring-1 ring-[#2B241E]/10">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            plan.all_completed ? "bg-[#388660]" : "bg-gradient-to-r from-[#F6C453] to-[#388660]"
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {plan.steps.map((step) => (
          <button
            key={step.step_id}
            type="button"
            onClick={() => handleOpenStep(step)}
            className={`group flex min-w-0 flex-col justify-between gap-2 rounded-2xl border-2 p-3.5 text-left transition ${
              step.completed
                ? "border-[#388660]/55 bg-[#EDF9F2]"
                : "border-[#2B241E]/12 bg-white/92 hover:border-[#D89216]/60 hover:bg-[#FFFBF0]"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <TokenIllustration iconKey={step.icon_key} size={42} />
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold text-[#68594B]">
                    第 {step.slot_index} 步 · 约 {step.estimated_minutes} 分钟
                  </span>
                  <h3 className="truncate text-sm font-extrabold text-[#2B241E]">{step.title_zh}</h3>
                </div>
              </div>
              {step.completed && (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#388660]" aria-label="已完成" />
              )}
            </div>
            <p className="text-[11px] font-semibold leading-snug text-[#68594B]">
              {step.completed ? `✅ ${step.completed_via_zh || "今天已完成"}` : step.reason_zh}
            </p>
          </button>
        ))}
      </div>
    </section>
  );
}

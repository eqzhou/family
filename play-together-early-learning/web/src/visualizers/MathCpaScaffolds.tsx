import { Eye, RotateCcw } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { speakText } from "../speech/speechBridge";
import { playMarimbaStep, playTapPop } from "../speech/soundEffects";
import type { MathVisualSpec } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

interface CpaProps {
  spec: MathVisualSpec;
  problemId: string;
  disabled: boolean;
  feedbackStatus: "idle" | "correct" | "retry" | "guided";
  highlighted: string | null;
  onChoose: (val: string) => void;
}

export function MathCpaVisualBoard({
  spec,
  problemId,
  disabled,
  feedbackStatus,
  highlighted,
  onChoose,
}: CpaProps): ReactElement {
  const guided = feedbackStatus === "guided";
  const autoOpenCpa = feedbackStatus === "retry" || guided;
  const [manualCpaOpen, setManualCpaOpen] = useState(false);
  const [tappedSlots, setTappedSlots] = useState<number[]>([]);

  useEffect(() => {
    setManualCpaOpen(false);
    setTappedSlots([]);
  }, [problemId]);

  const showCpa = manualCpaOpen || autoOpenCpa;

  const handleTapMissingSlot = (slotIdx: number) => {
    if (tappedSlots.includes(slotIdx)) {
      playTapPop();
      setTappedSlots((prev) => prev.filter((x) => x !== slotIdx));
      return;
    }
    const nextCount = tappedSlots.length + 1;
    setTappedSlots((prev) => [...prev, slotIdx]);
    playMarimbaStep(nextCount - 1);
    void speakText(String(nextCount), "zh-CN");
  };

  if (spec.kind === "number_bond") {
    const missingCount = Math.max(0, spec.whole - spec.part_a);
    return (
      <div className="flex w-full flex-col items-center gap-3.5 py-1">
        <div className="flex flex-col items-center gap-2.5">
          <div className="flex h-16 w-22 items-center justify-center rounded-2xl border-2 border-[#2B241E] bg-[#F6D58E] text-3xl font-extrabold">
            {spec.whole}
          </div>
          <div className="flex items-center gap-12">
            <div className="h-5 w-0.5 -rotate-25 bg-[#2B241E]" />
            <div className="h-5 w-0.5 rotate-25 bg-[#2B241E]" />
          </div>
          <div className="flex items-center gap-8">
            <div className="flex h-16 w-20 items-center justify-center rounded-2xl border-2 border-[#2B241E] bg-[#FFFDF8] text-3xl font-bold">
              {spec.part_a}
            </div>
            <div
              className={`flex h-16 w-20 items-center justify-center rounded-2xl border-2 text-3xl font-extrabold ${
                guided
                  ? "border-[#388660] bg-[#EBF7F0] text-[#225C3E]"
                  : "border-dashed border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]"
              }`}
            >
              {guided ? missingCount : "?"}
            </div>
          </div>
        </div>

        {!autoOpenCpa && (
          <button
            type="button"
            aria-expanded={showCpa}
            onClick={() => {
              playTapPop();
              setManualCpaOpen((v) => !v);
            }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#2B241E]/25 bg-[#FAF6EE] px-3.5 py-1 text-xs font-extrabold text-[#68594B] hover:bg-[#F3EAD8]"
          >
            <Eye className="h-3.5 w-3.5" />
            {showCpa ? "收起图案格子" : "摆出图案格子数一数"}
          </button>
        )}

        {showCpa && spec.whole > 0 && spec.whole <= 20 && (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-[#2B241E]/15 bg-[#FFFDF8] p-3">
            <p className="text-xs font-bold text-[#68594B]">
              共 {spec.whole} 格：已占 {spec.part_a} 个，点空着的虚线格数数还差几个（已数{" "}
              {tappedSlots.length} 个）
            </p>
            <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
              {Array.from({ length: spec.whole }, (_, idx) => {
                const isKnownPart = idx < spec.part_a;
                const tapOrder = tappedSlots.indexOf(idx);
                if (isKnownPart) {
                  return (
                    <div
                      key={idx}
                      aria-label={`已知第 ${idx + 1} 个`}
                      className="flex size-11 items-center justify-center rounded-xl border border-[#2B241E]/20 bg-[#F3EAD8]/75 opacity-80 sm:size-12"
                    >
                      <TokenIllustration iconKey={spec.icon_key} size={30} />
                    </div>
                  );
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`待数格子 ${idx - spec.part_a + 1}`}
                    onClick={() => handleTapMissingSlot(idx)}
                    className={`relative flex size-11 items-center justify-center rounded-xl border-2 transition sm:size-12 ${
                      tapOrder >= 0 || guided
                        ? "border-[#388660] bg-[#EBF7F0] scale-105"
                        : "border-dashed border-[#D96B43]/60 bg-[#FFF5EE] hover:border-[#D96B43]"
                    }`}
                  >
                    {(tapOrder >= 0 || guided) && (
                      <span className="text-sm font-extrabold text-[#225C3E]">
                        {guided ? idx - spec.part_a + 1 : tapOrder + 1}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {tappedSlots.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  playTapPop();
                  setTappedSlots([]);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/20 bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-[#2B241E]"
              >
                <RotateCcw className="h-3 w-3" /> 重数空格
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  if (spec.kind === "compare_groups") {
    return (
      <div className="grid w-full max-w-lg grid-cols-2 gap-2 sm:gap-4">
        {[
          { label: "左边", count: spec.left_count, icon: spec.icon_key },
          { label: "右边", count: spec.right_count, icon: spec.secondary_icon_key },
        ].map((grp) => {
          const isPicked = highlighted === grp.label;
          const ringStyle =
            isPicked && (guided || feedbackStatus === "correct")
              ? "scale-103 border-[#388660] bg-[#EBF7F0] ring-4 ring-[#388660]/25"
              : isPicked && feedbackStatus === "retry"
                ? "animate-shake border-[#D96B43] bg-[#FFF5EE]"
                : "border-[#2B241E] bg-[#FFFDF8] hover:-translate-y-0.5 hover:bg-[#FFF9EB]";
          return (
            <button
              key={grp.label}
              type="button"
              disabled={disabled}
              onClick={() => onChoose(grp.label)}
              className={`flex flex-col items-center gap-3 rounded-2xl border-2 p-2 transition sm:p-5 ${ringStyle}`}
            >
              <span className="rounded-full bg-[#F3EAD8] px-3.5 py-1 text-sm font-extrabold text-[#2B241E]">
                选{grp.label}
              </span>
              <div className="flex flex-wrap justify-center gap-2">
                {Array.from({ length: grp.count }, (_, idx) => (
                  <TokenIllustration key={idx} iconKey={grp.icon} size={40} />
                ))}
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  if (spec.kind === "pattern_train") {
    return (
      <div className="flex flex-col items-center gap-5">
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] p-3.5">
          {spec.sequence_icons.map((ic, idx) => (
            <div
              key={idx}
              className="flex h-14 w-14 items-center justify-center rounded-xl border border-[#2B241E]/20 bg-[#FAF6EE]"
            >
              <TokenIllustration iconKey={ic} size={40} />
            </div>
          ))}
          <div className="flex h-14 w-14 items-center justify-center rounded-xl border-2 border-dashed border-[#D96B43] bg-[#FFF5EE] text-2xl font-extrabold text-[#D96B43]">
            ?
          </div>
        </div>
        <div className="flex items-center gap-4">
          {spec.choice_options.map((opt) => {
            const isPicked = highlighted === opt;
            const optStyle =
              isPicked && (guided || feedbackStatus === "correct")
                ? "scale-110 border-[#388660] bg-[#EBF7F0] ring-4 ring-[#388660]/25"
                : isPicked && feedbackStatus === "retry"
                  ? "animate-shake border-[#D96B43] bg-[#FFF5EE]"
                  : "border-[#2B241E] bg-[#FFFDF8] hover:scale-105 hover:bg-[#F6D58E]/40";
            return (
              <button
                key={opt}
                type="button"
                disabled={disabled}
                onClick={() => onChoose(opt)}
                className={`flex h-18 w-18 items-center justify-center rounded-2xl border-2 shadow-sm transition ${optStyle}`}
              >
                <TokenIllustration iconKey={opt} size={48} />
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const missingBalance = Math.max(0, spec.left_total - spec.right_known);
  return (
    <div className="flex flex-col items-center gap-3 py-2">
      <div className="flex flex-wrap items-center justify-center gap-6 rounded-2xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] px-6 py-5 sm:gap-10">
        <div className="flex flex-col items-center gap-1">
          <span className="text-xs font-bold text-[#68594B]">左盘重量</span>
          <div className="flex h-15 w-20 items-center justify-center rounded-xl bg-[#DCEAF7] text-2xl font-extrabold">
            {spec.left_total}
          </div>
        </div>
        <div className="text-2xl font-bold text-[#388660]">＝</div>
        <div className="flex flex-col items-center gap-1">
          <span className="text-xs font-bold text-[#68594B]">右盘重量</span>
          <div className="flex items-center gap-2">
            <div className="flex h-15 w-15 items-center justify-center rounded-xl bg-[#DCEAF7] text-2xl font-extrabold">
              {spec.right_known}
            </div>
            <span className="text-xl font-bold">+</span>
            <div
              className={`flex h-15 w-15 items-center justify-center rounded-xl border-2 text-2xl font-extrabold ${
                guided
                  ? "border-[#388660] bg-[#EBF7F0] text-[#225C3E]"
                  : "border-dashed border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]"
              }`}
            >
              {guided ? missingBalance : "?"}
            </div>
          </div>
        </div>
      </div>
      <div className="h-2.5 w-48 rounded-full bg-[#2B241E]" />

      {!autoOpenCpa && (
        <button
          type="button"
          aria-expanded={showCpa}
          onClick={() => {
            playTapPop();
            setManualCpaOpen((v) => !v);
          }}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#2B241E]/25 bg-[#FAF6EE] px-3.5 py-1 text-xs font-extrabold text-[#68594B] hover:bg-[#F3EAD8]"
        >
          <Eye className="h-3.5 w-3.5" />
          {showCpa ? "收起砝码对齐图" : "摆出小砝码对齐看看"}
        </button>
      )}

      {showCpa && spec.left_total > 0 && spec.left_total <= 20 && (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-[#2B241E]/15 bg-[#FFFDF8] p-3">
          <p className="text-xs font-bold text-[#68594B]">
            上下对齐比一比：右盘再放几个虚线小格就和左盘一样多？（已放 {tappedSlots.length} 个）
          </p>
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-1">
              <span className="w-10 text-xs font-extrabold text-[#68594B]">左盘</span>
              {Array.from({ length: spec.left_total }, (_, idx) => (
                <span
                  key={idx}
                  className="flex size-8 items-center justify-center rounded-lg bg-[#DCEAF7] text-xs font-extrabold text-[#1D4E7A]"
                >
                  {idx + 1}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="w-10 text-xs font-extrabold text-[#68594B]">右盘</span>
              {Array.from({ length: spec.left_total }, (_, idx) => {
                if (idx < spec.right_known) {
                  return (
                    <span
                      key={idx}
                      className="flex size-8 items-center justify-center rounded-lg bg-[#DCEAF7] text-xs font-extrabold text-[#1D4E7A]"
                    >
                      {idx + 1}
                    </span>
                  );
                }
                const tapOrder = tappedSlots.indexOf(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`右盘补齐第 ${idx - spec.right_known + 1} 个`}
                    onClick={() => handleTapMissingSlot(idx)}
                    className={`flex size-8 items-center justify-center rounded-lg border-2 text-xs font-extrabold transition ${
                      tapOrder >= 0 || guided
                        ? "border-[#388660] bg-[#EBF7F0] text-[#225C3E]"
                        : "border-dashed border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]"
                    }`}
                  >
                    {guided ? idx - spec.right_known + 1 : tapOrder >= 0 ? tapOrder + 1 : "+"}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

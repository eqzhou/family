import { Eye } from "lucide-react";
import { type ReactElement, useState } from "react";
import { playTapPop } from "../speech/soundEffects";
import type { MathVisualSpec } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  spec: MathVisualSpec;
  guided: boolean;
  autoOpenCpa: boolean;
  tappedSlots: number[];
  onTapMissingSlot: (idx: number) => void;
}

export function BalanceScaleBoard({
  spec,
  guided,
  autoOpenCpa,
  tappedSlots,
  onTapMissingSlot,
}: Props): ReactElement {
  const [manualOpen, setManualOpen] = useState(false);
  const showCpa = manualOpen || autoOpenCpa;

  if ((spec.substitute_ratio ?? 0) > 0 && (spec.substitute_left_count ?? 0) > 0) {
    const ratio = spec.substitute_ratio ?? 2;
    const leftCnt = spec.substitute_left_count ?? 2;
    return (
      <div className="flex flex-col items-center gap-4 py-2">
        <div className="flex items-center gap-3 rounded-2xl border-2 border-[#2B241E]/20 bg-[#FEF6E0] px-5 py-3">
          <TokenIllustration iconKey={spec.icon_key} size={38} />
          <span className="text-xl font-extrabold text-[#2B241E]">＝</span>
          <div className="flex items-center gap-1">
            {Array.from({ length: ratio }, (_, i) => (
              <TokenIllustration key={i} iconKey={spec.secondary_icon_key || "strawberry"} size={30} />
            ))}
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border-2 border-[#388660]/40 bg-[#FFFDF8] px-5 py-3">
          <div className="flex items-center gap-1.5">
            {Array.from({ length: leftCnt }, (_, i) => (
              <TokenIllustration key={i} iconKey={spec.icon_key} size={40} />
            ))}
          </div>
          <span className="text-xl font-extrabold text-[#388660]">＝</span>
          <span className="rounded-xl border-2 border-dashed border-[#D96B43] bg-[#FFF5EE] px-4 py-1.5 text-2xl font-extrabold text-[#D96B43]">
            {guided ? leftCnt * ratio : "?"}
          </span>
          <TokenIllustration iconKey={spec.secondary_icon_key || "strawberry"} size={30} />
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
            setManualOpen((v) => !v);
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
                <span key={idx} className="flex size-8 items-center justify-center rounded-lg bg-[#DCEAF7] text-xs font-extrabold text-[#1D4E7A]">
                  {idx + 1}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="w-10 text-xs font-extrabold text-[#68594B]">右盘</span>
              {Array.from({ length: spec.left_total }, (_, idx) => {
                if (idx < spec.right_known) {
                  return (
                    <span key={idx} className="flex size-8 items-center justify-center rounded-lg bg-[#DCEAF7] text-xs font-extrabold text-[#1D4E7A]">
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
                    onClick={() => onTapMissingSlot(idx)}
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

import { Check, Moon, X } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";

interface Props {
  onClose: () => void;
}

const GOODNIGHT_ITEMS = ["小熊/玩偶", "小绘本/积木", "窗外月亮与星星"] as const;
const TOTAL_CYCLES = 3;

export function BedtimeBreathingModal({ onClose }: Props): ReactElement {
  const [phase, setPhase] = useState<"inhale" | "hold" | "exhale" | "done">("inhale");
  const [cycle, setCycle] = useState(1);
  const [saidGoodnight, setSaidGoodnight] = useState<string[]>([]);

  useEffect(() => {
    if (phase === "done") return;
    const ms = phase === "inhale" ? 4000 : phase === "hold" ? 2000 : 4000;
    const timer = window.setTimeout(() => {
      if (phase === "inhale") setPhase("hold");
      else if (phase === "hold") setPhase("exhale");
      else if (cycle >= TOTAL_CYCLES) setPhase("done");
      else {
        setCycle((c) => c + 1);
        setPhase("inhale");
      }
    }, ms);
    return () => window.clearTimeout(timer);
  }, [phase, cycle]);

  const toggleItem = (item: string) => {
    setSaidGoodnight((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  };

  const phaseText =
    phase === "inhale"
      ? "跟着月亮慢慢吸气…"
      : phase === "hold"
        ? "轻轻停一小会儿…"
        : phase === "exhale"
          ? "像吹羽毛一样呼气…"
          : "呼——身体变得软绵绵啦";
  const ringScale = phase === "inhale" || phase === "hold" ? "scale-125" : "scale-90";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="2 分钟月亮呼吸睡前仪式"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C0E18]/92 p-4 backdrop-blur-xs"
    >
      <div className="flex w-full max-w-md flex-col items-center gap-5 rounded-3xl border border-[#F4C97A]/30 bg-[#191D2F] p-6 text-center text-[#F5EAD6] shadow-2xl">
        <div className="flex w-full items-center justify-between">
          <span className="text-xs font-extrabold text-[#F4C97A]">
            🌙 2 分钟月亮呼吸仪式（第 {Math.min(cycle, TOTAL_CYCLES)} / {TOTAL_CYCLES} 次）
          </span>
          <button type="button" aria-label="关闭呼吸仪式" onClick={onClose} className="rounded-full p-1.5 text-[#9F9BB2] hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative flex h-44 w-44 items-center justify-center">
          <div
            className={`absolute inset-0 rounded-full bg-[#F4C97A]/15 blur-xl transition-transform duration-[3800ms] ease-in-out ${ringScale}`}
          />
          <div
            className={`flex h-28 w-28 items-center justify-center rounded-full border-2 border-[#F4C97A]/70 bg-gradient-to-br from-[#F6D58E]/30 to-[#323A5C] transition-transform duration-[3800ms] ease-in-out ${ringScale}`}
          >
            <Moon className="h-12 w-12 text-[#F4C97A]" />
          </div>
        </div>

        <p className="text-lg font-extrabold text-[#F9EEDB]">{phaseText}</p>

        <div className="w-full space-y-2 rounded-2xl border border-white/10 bg-[#141724] p-3.5 text-left">
          <p className="text-xs font-bold text-[#B8B4C9]">顺便跟房间里的好朋友轻声说晚安：</p>
          <div className="flex flex-wrap gap-2">
            {GOODNIGHT_ITEMS.map((label) => {
              const checked = saidGoodnight.includes(label);
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => toggleItem(label)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                    checked ? "bg-[#388660] text-white" : "bg-[#1E2235] text-[#D9D2C5]"
                  }`}
                >
                  {checked && <Check className="h-3 w-3" />} 晚安{label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-full bg-[#F4C97A] px-6 py-2.5 text-sm font-extrabold text-[#181A24]"
        >
          {phase === "done" ? "准备好听晚安故事啦" : "完成仪式"}
        </button>
      </div>
    </div>
  );
}

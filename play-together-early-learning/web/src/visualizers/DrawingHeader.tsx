import { ArrowLeft, Brush, Sparkles, Star, Wand2 } from "lucide-react";
import type { ReactElement } from "react";
import { playTapPop } from "../speech/soundEffects";
import { stopSpeaking } from "../speech/speechBridge";

interface Props {
  studioMode: "sketch" | "prompt";
  availableStars: number;
  burstKey: number;
  onBack: () => void;
  onSelectMode: (mode: "sketch" | "prompt") => void;
}

export function DrawingHeader({
  studioMode,
  availableStars,
  burstKey,
  onBack,
  onSelectMode,
}: Props): ReactElement {
  return (
    <header className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#2B241E]/12 bg-[#FAF5EB]/92 px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(74,52,30,0.14)] backdrop-blur-md">
      <button
        type="button"
        onClick={() => {
          playTapPop();
          stopSpeaking();
          onBack();
        }}
        className="tactile-btn inline-flex items-center gap-1.5 rounded-xl border-[#2B241E]/22 bg-[#FFFDF8] px-3.5 py-1.5 text-sm font-extrabold text-[#2B241E] hover:bg-[#F3EAD8]"
      >
        <ArrowLeft className="h-4 w-4" /> 工坊
      </button>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-2xl border-2 border-[#2B241E] bg-[#FAF6EE] p-1 text-xs font-extrabold">
          <button
            type="button"
            aria-pressed={studioMode === "sketch"}
            onClick={() => onSelectMode("sketch")}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 transition ${
              studioMode === "sketch" ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
            }`}
          >
            <Brush className="h-3.5 w-3.5" /> 手绘变绘本
          </button>
          <button
            type="button"
            aria-pressed={studioMode === "prompt"}
            onClick={() => onSelectMode("prompt")}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 transition ${
              studioMode === "prompt" ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
            }`}
          >
            <Wand2 className="h-3.5 w-3.5" /> 词块直接画
          </button>
        </div>

        <div
          key={`star-${burstKey}`}
          className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#D89216]/45 bg-[#FEF6E0] px-3.5 py-1.5 text-xs font-extrabold text-[#7D520A] sm:text-sm ${
            burstKey > 0 ? "animate-star-bump" : ""
          }`}
        >
          <Star className="h-4 w-4 fill-[#D89216] text-[#D89216]" />
          星罐 {availableStars}
        </div>
      </div>
    </header>
  );
}

interface LineartBarProps {
  value: string;
  busy: boolean;
  onChange: (val: string) => void;
  onGenerate: () => void;
}

export function DrawingLineartBar({ value, busy, onChange, onGenerate }: LineartBarProps): ReactElement {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#2B241E]/15 bg-[#F4FBF7] p-2.5">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="AI 定制涂色线稿：例如“戴皇冠的小恐龙开小汽车”"
        className="min-w-[200px] flex-1 rounded-xl border border-[#2B241E]/25 bg-white px-3 py-1.5 text-xs font-semibold"
      />
      <button
        type="button"
        disabled={busy}
        onClick={onGenerate}
        className="inline-flex items-center gap-1 rounded-full border border-[#2B241E] bg-[#388660] px-3.5 py-1.5 text-xs font-extrabold text-white disabled:opacity-50"
      >
        <Sparkles className="h-3.5 w-3.5" />
        {busy ? "生成线稿中…" : "AI 定制涂色线稿"}
      </button>
    </div>
  );
}

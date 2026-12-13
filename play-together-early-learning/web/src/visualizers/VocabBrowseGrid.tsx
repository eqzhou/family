import { Star, Volume2 } from "lucide-react";
import type { ReactElement } from "react";
import { playTapPop } from "../speech/soundEffects";
import type { VocabWallItem } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

export const VOCAB_CATEGORIES: Array<{ id: string; label: string; icon: string }> = [
  { id: "all", label: "全部", icon: "star" },
  { id: "color", label: "颜色", icon: "color_red" },
  { id: "number", label: "数字", icon: "num_3" },
  { id: "animal", label: "动物", icon: "duck" },
  { id: "food", label: "食物", icon: "apple" },
  { id: "object", label: "事物", icon: "bus" },
  { id: "body_family", label: "身体", icon: "nose" },
  { id: "action", label: "动作", icon: "jump" },
];

export const VOCAB_STAGES = ["ALL", "E0", "E1", "E2", "E3"] as const;
export type VocabStageFilter = (typeof VOCAB_STAGES)[number];

interface FilterBarProps {
  activeCat: string;
  activeStage: VocabStageFilter;
  onlyUnmastered: boolean;
  onSelectCat: (cat: string) => void;
  onSelectStage: (stage: VocabStageFilter) => void;
  onToggleUnmastered: (checked: boolean) => void;
}

export function VocabFilterBar({
  activeCat,
  activeStage,
  onlyUnmastered,
  onSelectCat,
  onSelectStage,
  onToggleUnmastered,
}: FilterBarProps): ReactElement {
  return (
    <>
      <nav className="flex flex-wrap gap-2">
        {VOCAB_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              playTapPop();
              onSelectCat(cat.id);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] px-3.5 py-1.5 text-sm font-extrabold transition active:scale-95 ${
              activeCat === cat.id ? "bg-[#F6D58E] text-[#2B241E]" : "bg-[#FFFDF8] text-[#68594B]"
            }`}
          >
            <TokenIllustration iconKey={cat.icon} size={22} />
            {cat.label}
          </button>
        ))}
      </nav>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-[#68594B]">阶段：</span>
        {VOCAB_STAGES.map((stage) => (
          <button
            key={stage}
            type="button"
            onClick={() => {
              playTapPop();
              onSelectStage(stage);
            }}
            className={`rounded-full border border-[#2B241E] px-3 py-1 text-xs font-extrabold ${
              activeStage === stage ? "bg-[#D8E9FA] text-[#1D4E7A]" : "bg-[#FFFDF8] text-[#68594B]"
            }`}
          >
            {stage}
          </button>
        ))}
        <label className="ml-1 inline-flex items-center gap-1.5 rounded-full border border-[#2B241E]/25 bg-[#FFFDF8] px-3 py-1 text-xs font-bold text-[#2B241E]">
          <input
            type="checkbox"
            checked={onlyUnmastered}
            onChange={(e) => onToggleUnmastered(e.target.checked)}
            className="h-3.5 w-3.5"
          />
          仅看未熟练
        </label>
      </div>
    </>
  );
}

interface GridProps {
  items: VocabWallItem[];
  speakingId: string | null;
  onTapWord: (item: VocabWallItem) => void;
}

export function VocabBrowseGrid({ items, speakingId, onTapWord }: GridProps): ReactElement {
  return (
    <main className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4">
      {items.length === 0 && (
        <div className="col-span-full rounded-3xl border-2 border-dashed border-[#2B241E]/25 bg-[#FFFDF8] p-8 text-center">
          <p className="text-base font-extrabold text-[#2B241E]">这个筛选组合下暂时没有单词卡</p>
          <p className="mt-1 text-sm font-semibold text-[#68594B]">
            试试切换阶段、分类，或关闭「仅看未熟练」看看全部词库。
          </p>
        </div>
      )}
      {items.map((item) => {
        const isSpeaking = speakingId === item.id;
        const stars = item.mastery_level;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onTapWord(item)}
            className={`flex min-w-0 flex-col items-center justify-between gap-2.5 rounded-3xl border-2 p-2 sm:p-4 text-center transition hover:-translate-y-1 ${
              isSpeaking
                ? "scale-103 border-[#388660] bg-[#EBF7F0]"
                : "border-[#2B241E] bg-[#FFFDF8] hover:bg-[#FFF9EB]"
            }`}
          >
            <div className="flex w-full items-center justify-between">
              <span className="rounded-md bg-[#FAF6EE] px-2 py-0.5 text-[11px] font-bold text-[#68594B]">
                {item.stage}
              </span>
              <div className="flex items-center gap-0.5">
                {[1, 2, 3].map((idx) => (
                  <Star
                    key={idx}
                    className={`h-3.5 w-3.5 ${
                      idx <= stars ? "fill-[#D89216] text-[#D89216]" : "text-[#2B241E]/20"
                    }`}
                  />
                ))}
              </div>
            </div>
            <TokenIllustration iconKey={item.icon_key} size={84} tintHex={item.color_hex} />
            <div className="w-full [overflow-wrap:anywhere]">
              <div className="inline-flex max-w-full items-center gap-1.5 text-base sm:text-xl font-extrabold text-[#2B241E]">
                <span>{item.word}</span>
                <Volume2
                  className={`h-4 w-4 ${isSpeaking ? "animate-pulse text-[#388660]" : "text-[#68594B]"}`}
                />
              </div>
              <p className="text-xs font-semibold text-[#68594B]">{item.phonics_sound}</p>
            </div>
          </button>
        );
      })}
    </main>
  );
}

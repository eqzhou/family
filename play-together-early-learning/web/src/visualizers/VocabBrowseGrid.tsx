import { Check, ChevronDown, Maximize2, SlidersHorizontal, Star, Volume2 } from "lucide-react";
import { useState } from "react";
import {
  isVocabDueForReview, VOCAB_CATEGORIES, VOCAB_STAGES, type VocabFilterOptions, type VocabStageFilter,
} from "../services/vocabWallFilter";
import { playTapPop } from "../speech/soundEffects";
import type { VocabWallItem } from "../types/api";
import { TokenIllustration } from "./SvgIcons";
import { VocabPicture } from "./english/VocabPicture";

interface FilterBarProps extends VocabFilterOptions {
  dueCount: number;
  onSelectCat: (cat: string) => void;
  onSelectStage: (stage: VocabStageFilter) => void;
  onToggleUnmastered: (checked: boolean) => void;
  onToggleDueReview: (checked: boolean) => void;
  onToggleCvc: (checked: boolean) => void;
  onReset: () => void;
}

const pill = "inline-flex min-h-11 items-center justify-center gap-1 rounded-2xl border px-3 text-sm font-bold aria-pressed:border-[#2A654D] aria-pressed:bg-[#E2F2E6] aria-pressed:text-[#20553F] border-[#DFD5C3] bg-[#FFFDF8] text-[#68594B]";

export function VocabFilterBar({
  activeCat, activeStage, onlyUnmastered, onlyDueReview, onlyCvc, dueCount,
  onSelectCat, onSelectStage, onToggleUnmastered, onToggleDueReview, onToggleCvc, onReset,
}: FilterBarProps) {
  const [expanded, setExpanded] = useState(false);
  const [settings, setSettings] = useState(false);
  const filters = [
    { label: "还没得星", checked: onlyUnmastered, toggle: onToggleUnmastered },
    { label: "今天复习", checked: onlyDueReview, toggle: onToggleDueReview, count: dueCount },
    { label: "CVC 拼读词", checked: onlyCvc, toggle: onToggleCvc },
  ];
  const applied = filters.filter(f => f.checked).map(f => f.label);
  if (activeStage !== "ALL") applied.unshift(activeStage);
  const active = VOCAB_CATEGORIES.find(c => c.id === activeCat);
  const common = VOCAB_CATEGORIES.slice(0, 5);
  if (active && !common.includes(active)) common[4] = active;

  return (
    <section className="flex flex-col gap-2" aria-label="选择图卡">
      <div className="grid grid-cols-6 gap-1 sm:gap-2 lg:grid-cols-12">
        {VOCAB_CATEGORIES.map(cat => (
          <button key={cat.id} type="button" aria-pressed={activeCat === cat.id}
            onClick={() => { playTapPop(); onSelectCat(cat.id); setExpanded(false); }}
            className={`${expanded || common.includes(cat) ? "flex" : "hidden lg:flex"} min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border text-xs font-bold sm:text-sm ${activeCat === cat.id
              ? "border-[#347D61] bg-[#D9EFDF] text-[#174930] shadow-xs" : "border-transparent text-[#574938] hover:bg-white/80"}`}>
            <TokenIllustration iconKey={cat.icon} size={32} />
            {cat.id === "home" ? "居家" : cat.label}
          </button>
        ))}
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
          className={`flex items-center justify-center gap-1 rounded-2xl bg-[#F1E9D9] text-xs font-bold text-[#68594B] lg:hidden ${expanded ? "col-span-full min-h-11" : "min-h-16 flex-col"}`}>
          <ChevronDown className={`size-6 ${expanded ? "rotate-180" : ""}`} /> {expanded ? "收起分类" : "更多"}
        </button>
      </div>
      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-expanded={settings} onClick={() => setSettings(!settings)}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-left text-sm font-bold text-[#68594B]">
          <SlidersHorizontal className="size-4 shrink-0" />{applied.length ? applied.join(" · ") : "筛选图卡"}
          <ChevronDown className={`size-4 shrink-0 ${settings ? "rotate-180" : ""}`} />
        </button>
        {(applied.length > 0 || activeCat !== "all") && (
          <button type="button" onClick={() => { onReset(); setSettings(false); setExpanded(false); }}
            className="min-h-11 shrink-0 px-2 text-sm font-bold text-[#226247]">清空筛选</button>
        )}
      </div>
      {settings && (
        <div className="paper-card flex flex-col gap-2 rounded-3xl p-3">
          <div role="group" aria-label="单词阶段" className="grid grid-cols-5 gap-1.5">
            {VOCAB_STAGES.map(stage => (
              <button key={stage} type="button" aria-pressed={stage === activeStage}
                onClick={() => onSelectStage(stage)} className={`${pill} px-0!`}>
                {stage === "ALL" ? "全部" : stage}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {filters.map(({ label, checked, toggle, count }) => (
              <button key={label} type="button" aria-pressed={checked} onClick={() => toggle(!checked)} className={pill}>
                {checked && <Check className="size-4" />}{label} {count}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

interface GridProps {
  items: VocabWallItem[];
  speakingId: string | null;
  onTapWord: (item: VocabWallItem) => void;
  onOpenDetail: (item: VocabWallItem) => void;
  onReset: () => void;
}

export function VocabBrowseGrid({ items, speakingId, onTapWord, onOpenDetail, onReset }: GridProps) {
  if (!items.length) return (
    <div className="paper-card rounded-3xl p-6 text-center">
      <p className="mb-3 font-bold">这一组暂时没有图卡</p>
      <button type="button" className={pill} onClick={onReset}>看看全部图卡</button>
    </div>
  );
  return (
    <main className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 sm:gap-4">
      {items.map(item => {
        const playing = speakingId === item.id;
        return (
          <article key={item.id}
            className={`paper-card relative flex min-w-0 flex-col overflow-hidden rounded-3xl ${playing
              ? "ring-2 ring-[#327451] bg-[#F0FBF1]" : "hover:border-[#B5CDB9]"}`}>
            <button type="button" aria-label={`听发音 ${item.word}`} onClick={() => onTapWord(item)}
              className="flex w-full flex-1 flex-col items-center gap-1.5 rounded-3xl px-2 pb-3 pt-3 focus-visible:-outline-offset-4 motion-safe:active:scale-95">
              <span className="flex w-full items-center gap-1 pl-1 pr-9">
                <span role="img" aria-label={`已掌握 ${item.mastery_level} 星`} className="flex gap-0.5">
                  {[1, 2, 3].map(n => <Star key={n} className={`size-3.5 ${n <= item.mastery_level ? "fill-[#FFD368] text-[#B87813]" : "text-[#DAD2C3]"}`} />)}
                </span>
              </span>
              <span className="mt-2 grid w-full place-items-center rounded-[1.25rem] py-1.5 sm:py-3"
                style={{ backgroundColor: `${item.color_hex}10` }}>
                <VocabPicture item={item} size={94} />
              </span>
              <span className="flex max-w-full items-center gap-1 text-lg font-extrabold leading-tight sm:text-xl">
                <span lang="en" className="min-w-0 [overflow-wrap:anywhere]">{item.word}</span>
                <Volume2 className={`size-4 shrink-0 text-[#28654C] ${playing ? "motion-safe:animate-pulse" : ""}`} />
              </span>
              <span className="text-xs font-semibold text-[#68594B]">{item.visual_hint_zh || item.phonics_sound}</span>
              {isVocabDueForReview(item) && <span className="rounded-lg bg-[#FFF0DF] px-2 text-xs font-bold text-[#99411F]">今天复习</span>}
            </button>
            <button type="button" aria-label={`打开 ${item.word} 详情闪卡`}
              onClick={() => { playTapPop(); onOpenDetail(item); }}
              className="absolute right-0 top-0 grid size-11 place-items-center rounded-full text-[#68594B] hover:bg-[#FCE8B2]">
              <Maximize2 className="size-4" />
            </button>
          </article>
        );
      })}
    </main>
  );
}

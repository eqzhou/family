import { Lock, PlusCircle } from "lucide-react";
import { type ReactElement, useState } from "react";
import type { BadgeCategory, BadgeStatus } from "../../types/w4a";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  badges: BadgeStatus[];
  newlyUnlockedIds: string[];
  onPlaceBadge: (badge: BadgeStatus) => void;
}

const CATEGORIES: Array<{ id: "all" | BadgeCategory; label: string }> = [
  { id: "all", label: "全部" },
  { id: "stars", label: "星光" },
  { id: "streak", label: "坚持" },
  { id: "math", label: "数感" },
  { id: "english", label: "英语" },
  { id: "creative", label: "创作" },
  { id: "family", label: "陪伴" },
];

export function StickerBadgeTray({
  badges,
  newlyUnlockedIds,
  onPlaceBadge,
}: Props): ReactElement {
  const [cat, setCat] = useState<"all" | BadgeCategory>("all");
  const [onlyUnlocked, setOnlyUnlocked] = useState(false);
  const newSet = new Set(newlyUnlockedIds);

  const filtered = badges.filter((b) => {
    if (cat !== "all" && b.category !== cat) return false;
    if (onlyUnlocked && !b.unlocked) return false;
    return true;
  });

  return (
    <section className="paper-card flex flex-col gap-3 rounded-3xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCat(item.id)}
              className={`rounded-full px-3 py-1 text-xs font-extrabold transition ${
                cat === item.id
                  ? "bg-[#2B241E] text-white"
                  : "bg-[#FAF6EE] text-[#68594B] hover:bg-[#F3EAD8]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setOnlyUnlocked((v) => !v)}
          className={`rounded-full border px-3 py-1 text-xs font-extrabold ${
            onlyUnlocked
              ? "border-[#388660] bg-[#EDF9F2] text-[#225C3E]"
              : "border-[#2B241E]/18 bg-white text-[#68594B]"
          }`}
        >
          {onlyUnlocked ? "仅看已解锁 ✓" : "显示全部贴纸"}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {filtered.map((badge) => {
          const isNew = newSet.has(badge.id);
          const pct = Math.min(100, Math.round((badge.progress / Math.max(1, badge.target)) * 100));
          return (
            <button
              key={badge.id}
              type="button"
              disabled={!badge.unlocked}
              onClick={() => onPlaceBadge(badge)}
              className={`relative flex flex-col items-center gap-1.5 rounded-2xl border-2 p-3 text-center transition ${
                badge.unlocked
                  ? "border-[#2B241E]/15 bg-[#FFFDF8] hover:border-[#D89216] hover:bg-[#FFFBF0]"
                  : "cursor-not-allowed border-dashed border-[#2B241E]/15 bg-[#FAF6EE]/75 opacity-75"
              }`}
            >
              {isNew && (
                <span className="absolute right-2 top-2 rounded-full bg-[#D96B43] px-2 py-0.5 text-[10px] font-extrabold text-white">
                  新解锁
                </span>
              )}
              {badge.unlocked ? (
                <TokenIllustration iconKey={badge.icon_key} size={54} />
              ) : (
                <div className="relative flex h-[54px] w-[54px] items-center justify-center opacity-35 grayscale">
                  <TokenIllustration iconKey={badge.icon_key} size={52} />
                  <Lock className="absolute h-5 w-5 text-[#2B241E]" />
                </div>
              )}
              <span className="text-xs font-extrabold text-[#2B241E]">{badge.title_zh}</span>
              <span className="line-clamp-2 text-[10px] font-semibold text-[#68594B]">
                {badge.desc_zh}
              </span>
              {badge.unlocked ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EDF9F2] px-2 py-0.5 text-[10px] font-extrabold text-[#225C3E]">
                  <PlusCircle className="h-3 w-3" /> 放到场景
                </span>
              ) : (
                <div className="w-full">
                  <div className="h-1.5 overflow-hidden rounded-full bg-white">
                    <div
                      className="h-full rounded-full bg-[#D89216]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="mt-0.5 block text-[10px] font-bold text-[#7D520A]">
                    {badge.progress}/{badge.target}
                  </span>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

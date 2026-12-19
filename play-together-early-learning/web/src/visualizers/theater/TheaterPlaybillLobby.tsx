import { Clapperboard, Crown, Repeat2, Sparkles, Star } from "lucide-react";
import { type ReactElement, useState } from "react";
import type { RoleplayScenario, TheaterCategory } from "../../types/api";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  scenarios: RoleplayScenario[];
  completedShowIds: string[];
  badgeCount?: number;
  roleSwapMode: boolean;
  onToggleRoleSwap: (next: boolean) => void;
  onOpenCustomModal: () => void;
  onOpenCollection: () => void;
  onSelectShow: (scenario: RoleplayScenario) => void;
}

const CATEGORIES: Array<"全部" | TheaterCategory> = [
  "全部",
  "生活日常",
  "动物派对",
  "奇幻冒险",
  "睡前晚安",
];

export function TheaterPlaybillLobby({
  scenarios,
  completedShowIds,
  badgeCount = 0,
  roleSwapMode,
  onToggleRoleSwap,
  onOpenCustomModal,
  onOpenCollection,
  onSelectShow,
}: Props): ReactElement {
  const [filter, setFilter] = useState<"全部" | TheaterCategory>("全部");
  const filtered =
    filter === "全部" ? scenarios : scenarios.filter((sc) => sc.category_tag === filter);
  const completedSet = new Set(completedShowIds);

  return (
    <section className="flex flex-col gap-5">
      <div className="paper-card flex flex-col gap-4 rounded-3xl bg-gradient-to-br from-[#FFF9EB] via-[#FFFDF8] to-[#F3FBF5] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#8F2525] text-[#FEF08A] shadow-xs">
              <Clapperboard className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-[#2B241E] sm:text-2xl">
                森林童话剧场 · {scenarios.length} 部好戏等你开演
              </h1>
              <p className="text-xs font-semibold text-[#68594B] sm:text-sm">
                支持年龄自适应句长、前幕剧情呼应、角色反串当店长与专属定制剧场！
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenCollection}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#D89216] bg-[#FEF6E0] px-4 py-1.5 text-xs font-extrabold text-[#7D520A] hover:bg-[#FDE68A]"
          >
            <Crown className="h-4 w-4 text-[#D89216]" />
            收藏柜 · {Math.max(badgeCount, completedShowIds.length)} 枚勋章
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={roleSwapMode}
            onClick={() => onToggleRoleSwap(!roleSwapMode)}
            className={`inline-flex items-center gap-1.5 rounded-full border-2 px-4 py-1.5 text-xs font-extrabold transition sm:text-sm ${
              roleSwapMode
                ? "border-[#312E81] bg-[#EEF2FF] text-[#312E81]"
                : "border-[#2B241E]/22 bg-white text-[#68594B]"
            }`}
          >
            <Repeat2 className="h-4 w-4" />
            {roleSwapMode ? "角色反串已开启：宝贝当店长！" : "切换「角色反串模式」"}
          </button>

          <button
            type="button"
            onClick={onOpenCustomModal}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#8F2525] bg-[#8F2525] px-4 py-1.5 text-xs font-extrabold text-[#FEF08A] sm:text-sm"
          >
            <Sparkles className="h-4 w-4" /> 自选主角定制小剧场
          </button>
        </div>

        <nav className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`tactile-btn rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
                filter === cat
                  ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
                  : "border-[#2B241E]/18 bg-[#FFFDF8] text-[#68594B] hover:bg-[#FFF9EB]"
              }`}
            >
              {cat === "全部" ? `全部剧目 (${scenarios.length})` : cat}
            </button>
          ))}
        </nav>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {filtered.map((sc) => {
          const done = completedSet.has(sc.id);
          return (
            <button
              key={sc.id}
              type="button"
              onClick={() => onSelectShow(sc)}
              style={{ backgroundColor: sc.setting_bg }}
              className="paper-card group flex flex-col justify-between gap-4 rounded-3xl p-5 text-left transition hover:-translate-y-1 hover:border-[#D96B43]/55 active:scale-[0.99]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div className="relative flex items-end">
                    <TokenIllustration iconKey={sc.host_icon} size={74} />
                    {sc.co_star_icon && (
                      <div className="-ml-4 translate-y-1 opacity-95">
                        <TokenIllustration iconKey={sc.co_star_icon} size={44} />
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-extrabold text-[#68594B]">
                        {sc.category_tag}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[#D89216]">
                        {Array.from({ length: Math.max(1, sc.difficulty_stars) }, (_, i) => (
                          <Star key={i} className="h-3 w-3 fill-[#D89216]" />
                        ))}
                      </span>
                    </div>
                    <h2 className="mt-1 text-lg font-extrabold text-[#2B241E]">{sc.title_zh}</h2>
                    <p className="text-xs font-bold text-[#68594B]">{sc.title_en}</p>
                  </div>
                </div>

                {done && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#388660] px-2.5 py-1 text-[11px] font-extrabold text-white">
                    <Crown className="h-3 w-3" /> 已谢幕
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {sc.acts.map((act) => (
                  <span
                    key={act.act_number}
                    className="rounded-lg bg-white/80 px-2.5 py-1 text-[11px] font-bold text-[#5C4E41]"
                  >
                    第 {act.act_number} 幕 · {act.act_title_zh}
                  </span>
                ))}
              </div>

              <div className="flex items-center justify-between border-t border-[#2B241E]/10 pt-3 text-xs font-extrabold">
                <span className="text-[#68594B]">
                  {roleSwapMode ? "你将扮演：小店长 / 主持人" : `主演：${sc.host_name_zh}`}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#8F2525] px-3.5 py-1.5 text-white transition group-hover:bg-[#A93226]">
                  <Sparkles className="h-3.5 w-3.5 text-[#FEF08A]" />
                  {roleSwapMode ? "反串开演 →" : done ? "再演一遍" : "拉开大幕 →"}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

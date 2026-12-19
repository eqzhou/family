import { Sparkles, X } from "lucide-react";
import { type ReactElement, useState } from "react";
import type {
  CustomTheaterReq,
  TheaterGoalKey,
  TheaterHeroKey,
  TheaterStageTheme,
} from "../../types/theater";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  creating: boolean;
  onClose: () => void;
  onCreate: (req: CustomTheaterReq) => void;
}

const HEROES: Array<{ key: TheaterHeroKey; label: string }> = [
  { key: "rabbit", label: "小兔" },
  { key: "bear", label: "小熊" },
  { key: "dino", label: "小恐龙" },
  { key: "cat", label: "小橘猫" },
  { key: "duck", label: "小黄鸭" },
  { key: "fox", label: "小狐狸" },
  { key: "lion", label: "小狮子" },
  { key: "frog", label: "小青蛙" },
];

const SETTINGS: Array<{ key: TheaterStageTheme; label: string }> = [
  { key: "meadow", label: "阳光草地" },
  { key: "pond", label: "荷叶池塘" },
  { key: "sunset", label: "夕阳小店" },
  { key: "magic", label: "彩虹魔法屋" },
  { key: "ocean", label: "海底星光城" },
  { key: "night", label: "星空晚安堡" },
  { key: "picnic", label: "花朵野餐垫" },
  { key: "road", label: "彩色公路站" },
];

const GOALS: Array<{ key: TheaterGoalKey; label: string; emoji: string }> = [
  { key: "picnic", label: "分享野餐", emoji: "🧺" },
  { key: "treasure", label: "寻宝探险", emoji: "🗺️" },
  { key: "party", label: "快乐派对", emoji: "🎉" },
  { key: "bedtime", label: "晚安道梦", emoji: "🌙" },
];

export function TheaterCustomModal({ creating, onClose, onCreate }: Props): ReactElement {
  const [hero, setHero] = useState<TheaterHeroKey>("dino");
  const [setting, setSetting] = useState<TheaterStageTheme>("meadow");
  const [goal, setGoal] = useState<TheaterGoalKey>("picnic");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI 定制小剧场"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B241E]/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="paper-card animate-pop flex w-full max-w-lg flex-col gap-4 rounded-[28px] border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="inline-flex items-center gap-1.5 text-xl font-extrabold text-[#2B241E]">
            <Sparkles className="h-5 w-5 text-[#D96B43]" /> 定制专属 3 幕小剧场
          </h2>
          <button
            type="button"
            aria-label="关闭定制窗口"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2B241E]/20 bg-[#FAF6EE]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div>
          <p className="mb-2 text-xs font-extrabold text-[#68594B]">1. 选一位主角小动物</p>
          <div className="grid grid-cols-4 gap-2">
            {HEROES.map((h) => (
              <button
                key={h.key}
                type="button"
                onClick={() => setHero(h.key)}
                className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-2 text-xs font-extrabold ${
                  hero === h.key ? "border-[#2B241E] bg-[#F6D58E]" : "border-[#2B241E]/18 bg-[#FAF6EE]"
                }`}
              >
                <TokenIllustration iconKey={h.key} size={36} />
                <span>{h.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-extrabold text-[#68594B]">2. 选一个舞台场景</p>
          <div className="flex flex-wrap gap-2">
            {SETTINGS.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setSetting(s.key)}
                className={`rounded-full border-2 px-3 py-1 text-xs font-extrabold ${
                  setting === s.key ? "border-[#2B241E] bg-[#D8E9FA]" : "border-[#2B241E]/18 bg-[#FAF6EE]"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-extrabold text-[#68594B]">3. 选一个剧情小目标</p>
          <div className="grid grid-cols-2 gap-2">
            {GOALS.map((g) => (
              <button
                key={g.key}
                type="button"
                onClick={() => setGoal(g.key)}
                className={`rounded-2xl border-2 px-3 py-2 text-sm font-extrabold ${
                  goal === g.key ? "border-[#2B241E] bg-[#EBF7F0] text-[#225C3E]" : "border-[#2B241E]/18 bg-[#FAF6EE]"
                }`}
              >
                <span className="mr-1" aria-hidden="true">{g.emoji}</span>
                {g.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={creating}
          onClick={() => onCreate({ hero_icon: hero, setting_theme: setting, goal_key: goal })}
          className="tactile-btn mt-1 rounded-full border-2 border-[#2B241E] bg-[#8F2525] py-3 text-base font-extrabold text-[#FEF08A] disabled:opacity-55"
        >
          {creating ? "正在搭建舞台…" : "马上拉开大幕开演！ →"}
        </button>
      </div>
    </div>
  );
}

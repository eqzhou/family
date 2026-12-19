import { Plus, Sparkles } from "lucide-react";
import { type FormEvent, type ReactElement, useState } from "react";
import type {
  CreateHabitReq,
  HabitCategory,
  HabitScheduleRule,
  HabitTemplateItem,
  HabitTimeOfDay,
} from "../types/companion";
import {
  CATEGORY_LABELS,
  SCHEDULE_RULE_LABELS,
  TIME_OF_DAY_LABELS,
} from "./family/familyMeta";

interface Props {
  busy: boolean;
  templates?: HabitTemplateItem[];
  onCreate: (req: CreateHabitReq) => Promise<boolean>;
}

const HABIT_ICONS: Array<{ key: string; label: string }> = [
  { key: "studio_storybook", label: "共读" },
  { key: "frog", label: "运动" },
  { key: "bear", label: "收玩具" },
  { key: "star", label: "聊开心事" },
  { key: "apple", label: "自理" },
  { key: "studio_palette", label: "涂鸦手工" },
  { key: "bird", label: "亲情沟通" },
  { key: "kite", label: "户外" },
];

export function FamilyHabitComposer({ busy, templates = [], onCreate }: Props): ReactElement {
  const [titleZh, setTitleZh] = useState("");
  const [subtitleZh, setSubtitleZh] = useState("");
  const [iconKey, setIconKey] = useState("star");
  const [rewardStars, setRewardStars] = useState(1);
  const [category, setCategory] = useState<HabitCategory>("companion");
  const [timeOfDay, setTimeOfDay] = useState<HabitTimeOfDay>("any");
  const [scheduleRule, setScheduleRule] = useState<HabitScheduleRule>("daily");
  const [errMsg, setErrMsg] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const clean = titleZh.trim();
    if (!clean) {
      setErrMsg("请输入家庭陪伴小约定名称，例如：晚饭后一起散步");
      return;
    }
    setErrMsg("");
    const ok = await onCreate({
      title_zh: clean,
      subtitle_zh: subtitleZh.trim(),
      icon_key: iconKey,
      reward_stars: rewardStars,
      category,
      time_of_day: timeOfDay,
      schedule_rule: scheduleRule,
    });
    if (ok) {
      setTitleZh("");
      setSubtitleZh("");
    }
  };

  return (
    <div className="paper-card flex flex-col gap-3 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 sm:p-5">
      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3">
        <span className="text-sm font-extrabold text-[#2B241E]">
          新增家庭日常陪伴小约定（最多 12 项）
        </span>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <input
            type="text"
            maxLength={48}
            value={titleZh}
            onChange={(e) => setTitleZh(e.target.value)}
            placeholder="习惯名称，如：和爷爷奶奶视频问好"
            className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3.5 py-2 text-sm font-semibold"
          />
          <input
            type="text"
            maxLength={80}
            value={subtitleZh}
            onChange={(e) => setSubtitleZh(e.target.value)}
            placeholder="温馨小提示（可选）"
            className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3.5 py-2 text-sm font-semibold"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
            <select aria-label="习惯分类" value={category} onChange={(e) => setCategory(e.target.value as HabitCategory)} className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-2.5 py-1.5">
              {(Object.keys(CATEGORY_LABELS) as HabitCategory[]).map((k) => (
                <option key={k} value={k}>分类：{CATEGORY_LABELS[k]}</option>
              ))}
            </select>
            <select aria-label="习惯时段" value={timeOfDay} onChange={(e) => setTimeOfDay(e.target.value as HabitTimeOfDay)} className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-2.5 py-1.5">
              {(Object.keys(TIME_OF_DAY_LABELS) as HabitTimeOfDay[]).map((k) => (
                <option key={k} value={k}>时段：{TIME_OF_DAY_LABELS[k]}</option>
              ))}
            </select>
            <select aria-label="排期规则" value={scheduleRule} onChange={(e) => setScheduleRule(e.target.value as HabitScheduleRule)} className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-2.5 py-1.5">
              {(Object.keys(SCHEDULE_RULE_LABELS) as HabitScheduleRule[]).map((k) => (
                <option key={k} value={k}>频率：{SCHEDULE_RULE_LABELS[k]}</option>
              ))}
            </select>
            <select aria-label="陪伴图标" value={iconKey} onChange={(e) => setIconKey(e.target.value)} className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-2.5 py-1.5">
              {HABIT_ICONS.map((ic) => (
                <option key={ic.key} value={ic.key}>图标：{ic.label}</option>
              ))}
            </select>
            <select aria-label="打卡奖励星星" value={rewardStars} onChange={(e) => setRewardStars(Number(e.target.value))} className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-2.5 py-1.5">
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>+{n} ⭐</option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#388660] px-5 py-2 text-xs font-extrabold text-white disabled:opacity-50 sm:text-sm"
          >
            <Plus className="h-4 w-4" /> {busy ? "添加中..." : "添加小约定"}
          </button>
        </div>
        {errMsg && <p className="text-xs font-extrabold text-[#D96B43]">{errMsg}</p>}
      </form>

      {templates.length > 0 && (
        <div className="border-t border-[#2B241E]/12 pt-3">
          <p className="mb-2 inline-flex items-center gap-1 text-xs font-extrabold text-[#7D520A]">
            <Sparkles className="h-3.5 w-3.5" /> 分龄习惯模板库（点一下快速添加）
          </p>
          <div className="flex flex-wrap gap-1.5">
            {templates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                disabled={busy}
                onClick={() =>
                  void onCreate({
                    title_zh: tpl.title_zh,
                    subtitle_zh: tpl.subtitle_zh,
                    icon_key: tpl.icon_key,
                    reward_stars: tpl.reward_stars,
                    category: tpl.category,
                    time_of_day: tpl.time_of_day,
                    schedule_rule: tpl.schedule_rule,
                  })
                }
                className="rounded-full border border-[#2B241E]/18 bg-[#FAF6EE] px-3 py-1 text-[11px] font-bold text-[#2B241E] hover:bg-[#F6D58E] disabled:opacity-50"
              >
                <span className="mr-1 text-[#7D520A]">[{tpl.age_band_zh}]</span>
                {tpl.title_zh}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

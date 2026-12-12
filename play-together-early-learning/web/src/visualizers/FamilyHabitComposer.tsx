import { Plus } from "lucide-react";
import { type FormEvent, type ReactElement, useState } from "react";
import type { CreateHabitReq } from "../types/api";

interface Props {
  busy: boolean;
  onCreate: (req: CreateHabitReq) => Promise<boolean>;
}

const HABIT_ICONS: Array<{ key: string; label: string }> = [
  { key: "studio_storybook", label: "共读" },
  { key: "frog", label: "运动" },
  { key: "bear", label: "收玩具" },
  { key: "star", label: "聊开心事" },
  { key: "apple", label: "好好吃饭" },
  { key: "studio_palette", label: "涂鸦手工" },
];

export function FamilyHabitComposer({ busy, onCreate }: Props): ReactElement {
  const [titleZh, setTitleZh] = useState("");
  const [subtitleZh, setSubtitleZh] = useState("");
  const [iconKey, setIconKey] = useState("star");
  const [rewardStars, setRewardStars] = useState(1);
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
    });
    if (ok) {
      setTitleZh("");
      setSubtitleZh("");
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="paper-card flex flex-col gap-3 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 sm:p-5"
    >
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
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="陪伴图标"
            value={iconKey}
            onChange={(e) => setIconKey(e.target.value)}
            className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3 py-1.5 text-xs font-extrabold"
          >
            {HABIT_ICONS.map((ic) => (
              <option key={ic.key} value={ic.key}>
                图标：{ic.label}
              </option>
            ))}
          </select>
          <select
            aria-label="打卡奖励星星"
            value={rewardStars}
            onChange={(e) => setRewardStars(Number(e.target.value))}
            className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3 py-1.5 text-xs font-extrabold"
          >
            {[1, 2, 3].map((n) => (
              <option key={n} value={n}>
                打卡 +{n} ⭐
              </option>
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
  );
}

import { Save } from "lucide-react";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import { recommendEyeCareSeconds } from "../services/missionUi";
import type { ChildProfile, UpdateChildReq } from "../types/api";

interface Props {
  child: ChildProfile;
  saving: boolean;
  onUpdateProfile: (patch: UpdateChildReq, fallbackError: string) => void;
}

const AVATAR_CHOICES = ["🐣", "🌟", "🦊", "🐻", "🐰", "🦁", "🐼", "🦄"];

const LIMIT_CHOICES: Array<{ value: number; label: string }> = [
  { value: 0, label: "不限时（0）" },
  { value: 900, label: "15 分钟（3–4.5 岁推荐）" },
  { value: 1200, label: "20 分钟（4.5–7 岁推荐）" },
  { value: 1800, label: "30 分钟（7 岁+ 推荐）" },
];

function formatLimit(seconds: number): string {
  if (seconds <= 0) return "自由探索（不限时）";
  if (seconds % 60 === 0) return `每日 ${seconds / 60} 分钟护眼限时`;
  return `每日 ${seconds} 秒护眼限时`;
}

export function ChildProfileEditor({ child, saving, onUpdateProfile }: Props): ReactElement {
  const [name, setName] = useState(child.display_name);
  const [ageText, setAgeText] = useState(String(child.age_years));
  const [avatar, setAvatar] = useState(child.avatar_emoji);
  const [error, setError] = useState("");

  useEffect(() => {
    setName(child.display_name);
    setAgeText(String(child.age_years));
    setAvatar(child.avatar_emoji);
    setError("");
  }, [child.id, child.display_name, child.age_years, child.avatar_emoji]);

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const trimmed = name.trim();
    if (trimmed.length < 1 || trimmed.length > 20) {
      setError("昵称需为 1–20 个字符");
      return;
    }
    const age = Number(ageText);
    if (!Number.isFinite(age) || age < 1 || age > 15) {
      setError("年龄需在 1–15 岁之间");
      return;
    }
    setError("");
    onUpdateProfile(
      { display_name: trimmed, age_years: age, avatar_emoji: avatar },
      "孩子档案保存失败，请稍后重试",
    );
  };

  const limitOptions = LIMIT_CHOICES.some((option) => option.value === child.daily_limit_seconds)
    ? LIMIT_CHOICES
    : [...LIMIT_CHOICES, { value: child.daily_limit_seconds, label: `${child.daily_limit_seconds} 秒（自定义）` }];

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] p-3.5">
      <p className="text-xs font-bold text-[#68594B]">
        孩子档案与护眼限时（默认不限时；限时仅用于家长主动开启护眼提醒）
      </p>
      <form onSubmit={handleSave} className="flex flex-wrap items-end gap-2.5">
        <label className="flex flex-col gap-1 text-xs font-bold text-[#2B241E]">
          孩子昵称
          <input
            type="text"
            maxLength={20}
            value={name}
            disabled={saving}
            onChange={(e) => setName(e.target.value)}
            className="w-28 rounded-lg border border-[#2B241E]/25 bg-white px-2 py-1 text-sm font-semibold disabled:opacity-50"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold text-[#2B241E]">
          年龄（岁）
          <input
            type="number"
            min={1}
            max={15}
            step="0.5"
            value={ageText}
            disabled={saving}
            onChange={(e) => setAgeText(e.target.value)}
            className="w-20 rounded-lg border border-[#2B241E]/25 bg-white px-2 py-1 text-sm font-semibold disabled:opacity-50"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold text-[#2B241E]">
          头像表情
          <select
            value={avatar}
            disabled={saving}
            onChange={(e) => setAvatar(e.target.value)}
            className="rounded-lg border border-[#2B241E]/25 bg-white px-2 py-1 text-sm font-semibold disabled:opacity-50"
          >
            {AVATAR_CHOICES.includes(avatar) ? null : <option value={avatar}>{avatar}</option>}
            {AVATAR_CHOICES.map((emoji) => (
              <option key={emoji} value={emoji}>
                {emoji}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1 rounded-lg border-2 border-[#2B241E] bg-[#F6D58E] px-3 py-1.5 text-xs font-extrabold disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" /> {saving ? "保存中..." : "保存资料"}
        </button>
      </form>
      <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#2B241E]">
        <label className="flex flex-wrap items-center gap-2">
          {formatLimit(child.daily_limit_seconds)}：
          <select
            value={child.daily_limit_seconds}
            disabled={saving}
            onChange={(e) =>
              onUpdateProfile(
                { daily_limit_seconds: Number(e.target.value) },
                "护眼限时保存失败，请稍后重试",
              )
            }
            className="rounded-lg border border-[#2B241E]/25 bg-white px-2 py-1 text-xs font-semibold disabled:opacity-50"
          >
            {limitOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {child.daily_limit_seconds !== recommendEyeCareSeconds(child.age_years) && (
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              onUpdateProfile(
                { daily_limit_seconds: recommendEyeCareSeconds(child.age_years) },
                "护眼限时保存失败，请稍后重试",
              )
            }
            className="rounded-full border border-[#388660]/40 bg-[#EDF9F2] px-2.5 py-0.5 text-[11px] font-extrabold text-[#225C3E] hover:bg-[#DDF2E5] disabled:opacity-50"
          >
            设为分龄推荐 {recommendEyeCareSeconds(child.age_years) / 60} 分钟
          </button>
        )}
      </div>
      {error && <p className="text-xs font-bold text-[#D96B43]">{error}</p>}
    </div>
  );
}
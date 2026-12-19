import { Plus } from "lucide-react";
import { type FormEvent, type ReactElement, useState } from "react";
import { apiClient } from "../services/apiClient";
import { recommendEyeCareSeconds } from "../services/missionUi";
import type { AgeInteractionMode, ChildProfile, CreateChildReq } from "../types/api";
import { AVATAR_CHOICES } from "./ChildProfileEditor";

interface Props {
  title: string;
  description?: string;
  submitLabel: string;
  onCreated: (child: ChildProfile) => void;
}

function suggestModeForAge(age: number): AgeInteractionMode {
  return age < 4.5 ? "director" : "explorer";
}

export function AddChildCard({ title, description, submitLabel, onCreated }: Props): ReactElement {
  const [name, setName] = useState("");
  const [ageText, setAgeText] = useState("5.0");
  const [mode, setMode] = useState<AgeInteractionMode>("explorer");
  const [modeTouched, setModeTouched] = useState(false);
  const [avatar, setAvatar] = useState("🌟");
  const [avatarTouched, setAvatarTouched] = useState(false);
  const [dailyLimit, setDailyLimit] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleAgeChange = (value: string) => {
    setAgeText(value);
    const parsed = Number(value);
    if (!modeTouched && Number.isFinite(parsed) && parsed >= 1 && parsed <= 15) {
      setMode(suggestModeForAge(parsed));
    }
    if (!avatarTouched && Number.isFinite(parsed) && parsed >= 1 && parsed <= 15) {
      setAvatar(parsed < 4.5 ? "🐣" : "🌟");
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const trimmed = name.trim();
    const age = Number(ageText);
    if (!trimmed || trimmed.length > 20) {
      setError("请输入 1–20 字的宝贝昵称");
      return;
    }
    if (ageText.trim() === "" || !Number.isFinite(age) || age < 1 || age > 15) {
      setError("请输入 1 到 15 岁之间的有效年龄");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const req: CreateChildReq = {
        display_name: trimmed,
        age_years: age,
        mode,
        avatar_emoji: avatar,
        interests: [],
        math_stage: "M0",
        english_stage: "E0",
        daily_limit_seconds: dailyLimit,
      };
      const created = await apiClient.createChild(req);
      setName("");
      setDailyLimit(0);
      setModeTouched(false);
      setAvatarTouched(false);
      setAvatar("🌟");
      onCreated(created);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "创建宝贝档案失败，请重试");
    } finally {
      setSubmitting(false);
    }
  };

  const parsedAge = Number(ageText);
  const recSeconds = recommendEyeCareSeconds(Number.isFinite(parsedAge) ? parsedAge : 5);

  return (
    <section className="paper-card flex flex-col gap-4 rounded-3xl px-6 py-5">
      <div>
        <h2 className="text-lg font-extrabold text-[#2B241E]">{title}</h2>
        {description && <p className="mt-1 text-sm text-[#68594B]">{description}</p>}
      </div>
      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm font-bold text-[#2B241E]">
          宝贝昵称
          <input
            type="text"
            maxLength={20}
            aria-label="孩子名称"
            placeholder="如：朵朵"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-[#2B241E]">
          年龄（岁）
          <input
            type="number"
            min={1}
            max={15}
            step="0.5"
            aria-label="孩子年龄"
            value={ageText}
            onChange={(e) => handleAgeChange(e.target.value)}
            className="w-24 rounded-xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-2.5 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-[#2B241E]">
          头像表情
          <select
            aria-label="孩子头像"
            value={avatar}
            onChange={(e) => {
              setAvatarTouched(true);
              setAvatar(e.target.value);
            }}
            className="rounded-xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-2.5 py-2"
          >
            {AVATAR_CHOICES.map((emoji) => (
              <option key={emoji} value={emoji}>
                {emoji}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-[#2B241E]">
          学习模式
          <select
            aria-label="学习模式"
            value={mode}
            onChange={(e) => {
              setModeTouched(true);
              setMode(e.target.value as AgeInteractionMode);
            }}
            className="rounded-xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-2.5 py-2"
          >
            <option value="explorer">自主探索（4.5岁+）</option>
            <option value="director">家长实景陪玩（4.5岁以下）</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-[#2B241E]">
          护眼限时
          <select
            aria-label="每日护眼限时"
            value={dailyLimit}
            onChange={(e) => setDailyLimit(Number(e.target.value))}
            className="rounded-xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-2.5 py-2"
          >
            <option value={0}>不限时（0，默认）</option>
            <option value={900}>15 分钟（3–4.5 岁推荐）</option>
            <option value={1200}>20 分钟（4.5–7 岁推荐）</option>
            <option value={1800}>30 分钟（7 岁+ 推荐）</option>
          </select>
        </label>
        {dailyLimit !== recSeconds && (
          <button
            type="button"
            onClick={() => setDailyLimit(recSeconds)}
            className="rounded-xl border border-[#388660]/40 bg-[#F4FBF7] px-3 py-2 text-xs font-extrabold text-[#225C3E] hover:bg-[#E5F6EC]"
          >
            按年龄填入护眼建议（{recSeconds / 60} 分钟）
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="tactile-btn inline-flex items-center gap-1.5 rounded-xl border-[#225C3E] bg-[#388660] px-4 py-2 text-sm font-extrabold text-white hover:bg-[#317855] disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> {submitting ? "正在创建..." : submitLabel}
        </button>
      </form>
      {error && <p className="text-sm font-bold text-[#D96B43]">{error}</p>}
    </section>
  );
}

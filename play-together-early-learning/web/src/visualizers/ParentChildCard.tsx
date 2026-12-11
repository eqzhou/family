import { Printer, Trash2, Utensils } from "lucide-react";
import { type ReactElement, useState } from "react";
import type {
  AgeInteractionMode,
  ChildProfile,
  ChildStarSummary,
  EarnedSticker,
  EnglishStageCode,
  MasteryRecord,
  MathStageCode,
  ParentReport,
  ReviewQueueSummary,
  StarWish,
  UpdateChildReq,
} from "../types/api";
import { ParentMasteryPanel } from "./ParentMasteryPanel";
import { ParentStarsWishPanel } from "./ParentStarsWishPanel";
import { TokenIllustration } from "./SvgIcons";
import { ChildProfileEditor } from "./ChildProfileEditor";
import { ChildGrowthTrendPanel } from "./ChildGrowthTrendPanel";
import { WeeklyGrowthCard } from "./WeeklyGrowthCard";

interface Props {
  child: ChildProfile;
  masteryList: MasteryRecord[];
  reviewQueue?: ReviewQueueSummary | null;
  starSummary?: ChildStarSummary | null;
  wishes?: StarWish[];
  report: ParentReport | null;
  stickers: EarnedSticker[];
  saving: boolean;
  onUpdateProfile: (patch: UpdateChildReq, fallbackError: string) => void;
  onDelete: () => void;
  onOpenPrintable: () => void;
  onRefresh?: () => void;
}

export function ParentChildCard({
  child,
  masteryList,
  reviewQueue = null,
  starSummary = null,
  wishes = [],
  report,
  stickers,
  saving,
  onUpdateProfile,
  onDelete,
  onOpenPrintable,
  onRefresh,
}: Props): ReactElement {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newInterest, setNewInterest] = useState("");

  const handleAddInterest = () => {
    if (saving) return;
    const val = newInterest.trim();
    if (!val || child.interests.includes(val)) return;
    setNewInterest("");
    onUpdateProfile({ interests: [...child.interests, val] }, "兴趣标签保存失败，请稍后重试");
  };

  return (
    <section className="flex flex-col gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#2B241E]">
            {child.display_name}（{child.age_years} 岁）
          </h2>
          <p className="text-sm text-[#68594B]">
            已点亮技能 {masteryList.filter((m) => m.level >= 1).length} 项 · 魔法画作{" "}
            {stickers.length} 幅
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenPrintable}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#2B241E] bg-[#F6D58E] px-3.5 py-2 text-sm font-extrabold"
          >
            <Printer className="h-4 w-4" /> 打印今日 A4 练习纸
          </button>
          {confirmDelete ? (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setConfirmDelete(false);
                  onDelete();
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-[#D96B43] px-3 py-2 text-sm font-extrabold text-white disabled:opacity-50"
              >
                确认删除
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="inline-flex items-center rounded-xl border border-[#2B241E]/25 bg-white px-3 py-2 text-sm font-bold text-[#68594B]"
              >
                取消
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#D96B43]/40 bg-[#FFF5EE] px-3.5 py-2 text-sm font-extrabold text-[#D96B43] disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" /> 删除孩子
            </button>
          )}
        </div>
      </div>

      <ChildProfileEditor child={child} saving={saving} onUpdateProfile={onUpdateProfile} />

      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#FAF6EE] p-3.5 text-sm">
        <label className="font-bold">
          交互模式：
          <select
            disabled={saving}
            value={child.mode}
            onChange={(e) =>
              onUpdateProfile(
                { mode: e.target.value as AgeInteractionMode },
                "模式切换失败，请稍后重试",
              )
            }
            className="ml-1.5 rounded-lg border border-[#2B241E]/30 bg-white px-2 py-1 font-semibold"
          >
            <option value="explorer">可视化语音闯关 (5岁+)</option>
            <option value="director">父母实景导演 (3.5岁零盯屏)</option>
          </select>
        </label>
        <label className="font-bold">
          数学阶段：
          <select
            disabled={saving}
            value={child.math_stage}
            onChange={(e) =>
              onUpdateProfile(
                { math_stage: e.target.value as MathStageCode },
                "阶段保存失败，请稍后重试",
              )
            }
            className="ml-1 rounded-lg border border-[#2B241E]/30 bg-white px-2 py-1 font-semibold disabled:opacity-50"
          >
            {(["M0", "M1", "M2", "M3"] as const).map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </label>
        <label className="font-bold">
          英语阶段：
          <select
            disabled={saving}
            value={child.english_stage}
            onChange={(e) =>
              onUpdateProfile(
                { english_stage: e.target.value as EnglishStageCode },
                "阶段保存失败，请稍后重试",
              )
            }
            className="ml-1 rounded-lg border border-[#2B241E]/30 bg-white px-2 py-1 font-semibold disabled:opacity-50"
          >
            {(["E0", "E1", "E2", "E3"] as const).map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="font-bold text-[#68594B]">孩子偏好主题（融入题目与故事）：</span>
        {child.interests.map((tag) => (
          <button
            key={tag}
            type="button"
            disabled={saving}
            onClick={() =>
              onUpdateProfile(
                { interests: child.interests.filter((t) => t !== tag) },
                "兴趣标签保存失败，请稍后重试",
              )
            }
            className="rounded-full border border-[#2B241E]/20 bg-[#FFFDF8] px-2.5 py-0.5 font-bold hover:bg-[#FFF5EE] disabled:opacity-50"
            title="点击移除"
          >
            {tag} ×
          </button>
        ))}
        <div className="inline-flex items-center gap-1">
          <input
            type="text"
            disabled={saving}
            placeholder="+ 新兴趣"
            value={newInterest}
            onChange={(e) => setNewInterest(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleAddInterest();
              }
            }}
            className="w-24 rounded-full border border-[#2B241E]/25 bg-white px-2.5 py-0.5 font-semibold disabled:opacity-50"
          />
          <button
            type="button"
            disabled={saving || !newInterest.trim()}
            onClick={handleAddInterest}
            className="rounded-full border border-[#2B241E]/25 bg-[#F6D58E] px-2 py-0.5 font-extrabold text-[#2B241E] disabled:opacity-40"
          >
            添加
          </button>
        </div>
      </div>

      <ParentMasteryPanel masteryList={masteryList} reviewQueue={reviewQueue} />

      <WeeklyGrowthCard childId={child.id} />

      <ChildGrowthTrendPanel childId={child.id} childName={child.display_name} />

      {report ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE]/60 p-4">
          <p className="font-extrabold text-[#2B241E]">{report.summary_headline}</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-[#2B241E]">
            {report.strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
            {report.focus_points.map((f, i) => (
              <li key={i} className="font-semibold text-[#D96B43]">
                关注点：{f}
              </li>
            ))}
          </ul>
          <div className="mt-1 border-t border-[#2B241E]/10 pt-3">
            <div className="mb-1.5 inline-flex items-center gap-1.5 text-sm font-extrabold text-[#388660]">
              <Utensils className="h-4 w-4" /> 今晚餐桌 / 散步顺口聊建议：
            </div>
            <ul className="space-y-1.5 text-sm text-[#2B241E]">
              {report.dinner_table_prompts.map((p, i) => (
                <li key={i} className="rounded-lg bg-white px-3 py-2">
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <p className="rounded-2xl bg-[#FAF6EE] p-4 text-sm text-[#68594B]">
          今日尚未完成一整轮微任务，完成后将在此自动生成 30 秒学情战报与餐桌延伸话术。
        </p>
      )}

      <ParentStarsWishPanel
        child={child}
        starSummary={starSummary}
        wishes={wishes}
        onRefresh={() => onRefresh?.()}
      />

      {stickers.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-bold text-[#68594B]">英语魔法画笔贴纸收藏：</p>
          <div className="flex flex-wrap gap-2">
            {stickers.slice(0, 6).map((st) => (
              <div
                key={st.id}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B241E]/20 bg-[#FAF6EE] px-2.5 py-1 text-xs font-bold"
              >
                {st.image_url ? (
                  <img
                    src={st.image_url}
                    alt={st.english_phrase}
                    className="h-6 w-6 rounded-md object-cover"
                  />
                ) : (
                  <TokenIllustration
                    iconKey={st.icon_key}
                    size={24}
                    tintHex={st.color_hex}
                  />
                )}
                {st.english_phrase}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

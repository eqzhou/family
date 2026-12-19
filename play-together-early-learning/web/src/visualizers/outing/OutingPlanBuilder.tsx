import { Plus, Sparkles, X } from "lucide-react";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import {
  dedupeStringIds,
  formatNextWeekendDate,
  inferOutingCategoryFromTitle,
  OUTING_CATEGORY_LABELS,
} from "../../services/outingHelpers";
import type { ChildProfile } from "../../types/api";
import type {
  CreateOutingPlanReq,
  GenerateOutingPlanReq,
  OutingCategory,
  OutingPackingTemplate,
  OutingPlace,
} from "../../types/outing";

interface Props {
  childrenList: ChildProfile[];
  places: OutingPlace[];
  templates: OutingPackingTemplate[];
  busy: boolean;
  initialTitle?: string;
  initialPlaceId?: string;
  onGenerate: (req: GenerateOutingPlanReq) => Promise<boolean>;
  onCreateManual: (req: CreateOutingPlanReq) => Promise<boolean>;
  onClose?: () => void;
}

const CATEGORIES: OutingCategory[] = ["park", "museum", "water_play", "camping", "custom"];

export function OutingPlanBuilder({
  childrenList,
  places,
  templates,
  busy,
  initialTitle = "",
  initialPlaceId = "",
  onGenerate,
  onCreateManual,
  onClose,
}: Props): ReactElement {
  const [titleZh, setTitleZh] = useState(initialTitle);
  const [plannedDate, setPlannedDate] = useState(() => formatNextWeekendDate());
  const [category, setCategory] = useState<OutingCategory>(() =>
    initialTitle ? inferOutingCategoryFromTitle(initialTitle) : "park",
  );
  const [placeId, setPlaceId] = useState(initialPlaceId);
  const [templateId, setTemplateId] = useState("");
  const [selectedChildIds, setSelectedChildIds] = useState<string[]>(() =>
    childrenList.map((c) => c.id),
  );
  const [driveLimit, setDriveLimit] = useState(45);
  const [needsStroller, setNeedsStroller] = useState(() =>
    childrenList.some((c) => c.age_years <= 4),
  );
  const [notesZh, setNotesZh] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (initialTitle) {
      setTitleZh(initialTitle);
      setCategory(inferOutingCategoryFromTitle(initialTitle));
    }
  }, [initialTitle]);

  useEffect(() => {
    if (initialPlaceId) setPlaceId(initialPlaceId);
  }, [initialPlaceId]);

  useEffect(() => {
    setSelectedChildIds((prev) => {
      if (prev.length > 0) return prev.filter((id) => childrenList.some((c) => c.id === id));
      return childrenList.map((c) => c.id);
    });
  }, [childrenList]);

  const toggleChild = (cid: string) => {
    setSelectedChildIds((prev) =>
      prev.includes(cid) ? prev.filter((id) => id !== cid) : dedupeStringIds([...prev, cid]),
    );
  };

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErrorMsg("");
    const ok = await onGenerate({
      title_zh: titleZh.trim() || undefined,
      planned_date: plannedDate || undefined,
      place_id: placeId || null,
      category,
      participant_child_ids: dedupeStringIds(selectedChildIds),
      drive_limit_minutes: driveLimit,
      needs_stroller: needsStroller,
      notes_zh: notesZh.trim(),
      template_id: templateId || null,
      save: true,
    });
    if (ok) {
      setTitleZh("");
      setNotesZh("");
    }
  };

  const handleManualCreate = async () => {
    if (busy) return;
    const clean = titleZh.trim();
    if (!clean) {
      setErrorMsg("请填写出游计划标题后再手动创建");
      return;
    }
    setErrorMsg("");
    const pickedPlace = places.find((p) => p.id === placeId);
    const ok = await onCreateManual({
      title_zh: clean,
      planned_date: plannedDate || undefined,
      place_id: placeId || null,
      place_name_zh: pickedPlace?.name_zh ?? "",
      category,
      participant_child_ids: dedupeStringIds(selectedChildIds),
      template_id: templateId || null,
    });
    if (ok) {
      setTitleZh("");
      setNotesZh("");
    }
  };

  return (
    <form
      onSubmit={(e) => void handleGenerate(e)}
      className="paper-card flex flex-col gap-3.5 rounded-3xl border-2 border-[#388660] bg-gradient-to-br from-[#F4FBF6] via-[#FFFDF8] to-[#FEF9EC] p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-[#2B241E]">
            创建周末出游计划（自动晴雨双方案 + 寻宝 BINGO）
          </h2>
          <p className="text-xs font-semibold text-[#68594B]">
            读取参与宝贝的年龄、兴趣、数学与英语阶段，自动留出午餐与午睡缓冲；离线亦可兜底生成。
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            aria-label="收起新建计划"
            onClick={onClose}
            className="rounded-lg border border-[#2B241E]/18 bg-white p-1.5 text-[#68594B]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
        <input
          type="text"
          maxLength={80}
          value={titleZh}
          onChange={(e) => setTitleZh(e.target.value)}
          placeholder="标题（可选，如：去动物园看长颈鹿）"
          className="rounded-xl border border-[#2B241E]/25 bg-white px-3 py-2 text-sm font-semibold sm:col-span-2"
        />
        <input
          type="date"
          aria-label="计划出游日期"
          value={plannedDate}
          onChange={(e) => setPlannedDate(e.target.value)}
          className="rounded-xl border border-[#2B241E]/25 bg-white px-3 py-2 text-sm font-semibold"
        />
        <select
          aria-label="出游主题"
          value={category}
          onChange={(e) => setCategory(e.target.value as OutingCategory)}
          className="rounded-xl border border-[#2B241E]/25 bg-white px-3 py-2 text-sm font-semibold"
        >
          {CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {OUTING_CATEGORY_LABELS[cat]}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <select
          aria-label="关联宝藏去处"
          value={placeId}
          onChange={(e) => setPlaceId(e.target.value)}
          className="rounded-xl border border-[#2B241E]/25 bg-white px-3 py-2 text-xs font-bold"
        >
          <option value="">不限具体去处（自动规划）</option>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name_zh}（{p.drive_minutes} 分钟{p.rain_friendly ? " · 雨天可用" : ""}）
            </option>
          ))}
        </select>
        <select
          aria-label="打包模板"
          value={templateId}
          onChange={(e) => setTemplateId(e.target.value)}
          className="rounded-xl border border-[#2B241E]/25 bg-white px-3 py-2 text-xs font-bold"
        >
          <option value="">自动匹配同主题打包清单</option>
          {templates.map((tpl) => (
            <option key={tpl.id} value={tpl.id}>
              {tpl.title_zh}（{tpl.items.length} 项）
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 rounded-xl border border-[#2B241E]/25 bg-white px-3 py-2 text-xs font-bold">
          车程上限
          <input
            type="number"
            min={5}
            max={240}
            value={driveLimit}
            onChange={(e) => setDriveLimit(Math.max(5, Math.min(240, Number(e.target.value) || 45)))}
            className="w-16 rounded bg-[#FAF5EB] px-2 py-0.5 text-center font-extrabold"
          />
          分钟
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
        <span className="text-[#68594B]">参与宝贝：</span>
        {childrenList.map((ch) => {
          const picked = selectedChildIds.includes(ch.id);
          return (
            <button
              key={ch.id}
              type="button"
              aria-pressed={picked}
              onClick={() => toggleChild(ch.id)}
              className={`rounded-full border px-3 py-1 transition ${
                picked
                  ? "border-[#388660] bg-[#EDF9F2] text-[#225C3E]"
                  : "border-[#2B241E]/20 bg-white text-[#68594B]"
              }`}
            >
              {ch.avatar_emoji || "🌟"} {ch.display_name}（{ch.age_years}岁）
            </button>
          );
        })}
        <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 text-[#2B241E]">
          <input
            type="checkbox"
            checked={needsStroller}
            onChange={(e) => setNeedsStroller(e.target.checked)}
          />
          需要推车无障碍
        </label>
      </div>

      <input
        type="text"
        maxLength={200}
        value={notesZh}
        onChange={(e) => setNotesZh(e.target.value)}
        placeholder="补充偏好（可选，如：不想太早出门、孩子最近迷上恐龙）"
        className="rounded-xl border border-[#2B241E]/25 bg-white px-3 py-2 text-xs font-semibold"
      />

      {errorMsg && <p className="text-xs font-extrabold text-[#D96B43]">{errorMsg}</p>}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleManualCreate()}
          className="inline-flex items-center gap-1 rounded-full border-2 border-[#2B241E]/25 bg-white px-4 py-2 text-xs font-extrabold text-[#2B241E] disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> 仅建空白计划
        </button>
        <button
          type="submit"
          disabled={busy}
          className="tactile-btn inline-flex items-center gap-1.5 rounded-full border-[#225C3E] bg-[#388660] px-5 py-2 text-xs font-extrabold text-white disabled:opacity-50 sm:text-sm"
        >
          <Sparkles className="h-4 w-4" />
          {busy ? "正在规划晴雨双方案..." : "AI 生成晴雨双方案"}
        </button>
      </div>
    </form>
  );
}

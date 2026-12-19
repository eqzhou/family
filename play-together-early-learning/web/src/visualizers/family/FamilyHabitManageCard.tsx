import { ArrowDown, ArrowUp, Pencil, RotateCcw, Save, X } from "lucide-react";
import { type ReactElement, useState } from "react";
import type {
  FamilyHabitItem,
  HabitCategory,
  HabitScheduleRule,
  HabitTimeOfDay,
  UpdateHabitReq,
} from "../../types/companion";
import { ConfirmDeleteButton } from "../ConfirmDeleteButton";
import { CATEGORY_LABELS, SCHEDULE_RULE_LABELS, TIME_OF_DAY_LABELS } from "./familyMeta";

interface Props {
  habits: FamilyHabitItem[];
  archivedHabits: FamilyHabitItem[];
  busy: boolean;
  onUpdate: (habitId: string, req: UpdateHabitReq) => Promise<void>;
  onReorder: (orderedIds: string[]) => Promise<void>;
  onArchive: (habitId: string) => Promise<void>;
  onRestore: (habitId: string) => Promise<void>;
}

export function FamilyHabitManageCard({
  habits,
  archivedHabits,
  busy,
  onUpdate,
  onReorder,
  onArchive,
  onRestore,
}: Props): ReactElement {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [titleZh, setTitleZh] = useState("");
  const [subtitleZh, setSubtitleZh] = useState("");
  const [category, setCategory] = useState<HabitCategory>("companion");
  const [timeOfDay, setTimeOfDay] = useState<HabitTimeOfDay>("any");
  const [scheduleRule, setScheduleRule] = useState<HabitScheduleRule>("daily");
  const [rewardStars, setRewardStars] = useState(1);

  const startEdit = (habit: FamilyHabitItem) => {
    setEditingId(habit.id);
    setTitleZh(habit.title_zh);
    setSubtitleZh(habit.subtitle_zh);
    setCategory(habit.category ?? "companion");
    setTimeOfDay(habit.time_of_day ?? "any");
    setScheduleRule(habit.schedule_rule ?? "daily");
    setRewardStars(habit.reward_stars);
  };

  const handleSave = async (habitId: string) => {
    const clean = titleZh.trim();
    if (!clean) return;
    await onUpdate(habitId, {
      title_zh: clean,
      subtitle_zh: subtitleZh.trim(),
      category,
      time_of_day: timeOfDay,
      schedule_rule: scheduleRule,
      reward_stars: rewardStars,
    });
    setEditingId(null);
  };

  const move = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= habits.length) return;
    const ids = habits.map((h) => h.id);
    const [picked] = ids.splice(idx, 1);
    ids.splice(nextIdx, 0, picked);
    void onReorder(ids);
  };

  return (
    <div className="paper-card flex flex-col gap-3 rounded-3xl border border-[#2B241E]/18 bg-[#FFFDF8] p-4 sm:p-5">
      <h3 className="text-sm font-extrabold text-[#2B241E]">
        管理当前习惯（编辑 / 排序 / 归档 · {habits.length}/12）
      </h3>
      <div className="flex flex-col gap-2">
        {habits.map((h, idx) =>
          editingId === h.id ? (
            <div key={h.id} className="flex flex-col gap-2 rounded-2xl border-2 border-[#2B241E] bg-[#FAF6EE] p-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  maxLength={48}
                  value={titleZh}
                  onChange={(e) => setTitleZh(e.target.value)}
                  className="rounded-lg border border-[#2B241E]/25 bg-white px-2.5 py-1.5 text-xs font-bold"
                />
                <input
                  type="text"
                  maxLength={80}
                  value={subtitleZh}
                  onChange={(e) => setSubtitleZh(e.target.value)}
                  placeholder="小提示（可选）"
                  className="rounded-lg border border-[#2B241E]/25 bg-white px-2.5 py-1.5 text-xs font-semibold"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <select value={category} onChange={(e) => setCategory(e.target.value as HabitCategory)} className="rounded-lg border bg-white px-2 py-1">
                  {(Object.keys(CATEGORY_LABELS) as HabitCategory[]).map((k) => (
                    <option key={k} value={k}>{CATEGORY_LABELS[k]}</option>
                  ))}
                </select>
                <select value={timeOfDay} onChange={(e) => setTimeOfDay(e.target.value as HabitTimeOfDay)} className="rounded-lg border bg-white px-2 py-1">
                  {(Object.keys(TIME_OF_DAY_LABELS) as HabitTimeOfDay[]).map((k) => (
                    <option key={k} value={k}>{TIME_OF_DAY_LABELS[k]}</option>
                  ))}
                </select>
                <select value={scheduleRule} onChange={(e) => setScheduleRule(e.target.value as HabitScheduleRule)} className="rounded-lg border bg-white px-2 py-1">
                  {(Object.keys(SCHEDULE_RULE_LABELS) as HabitScheduleRule[]).map((k) => (
                    <option key={k} value={k}>{SCHEDULE_RULE_LABELS[k]}</option>
                  ))}
                </select>
                <select value={rewardStars} onChange={(e) => setRewardStars(Number(e.target.value))} className="rounded-lg border bg-white px-2 py-1">
                  {[1, 2, 3].map((n) => (
                    <option key={n} value={n}>+{n}⭐</option>
                  ))}
                </select>
                <button type="button" disabled={busy} onClick={() => void handleSave(h.id)} className="inline-flex items-center gap-1 rounded-full bg-[#388660] px-3 py-1 text-white">
                  <Save className="h-3 w-3" /> 保存
                </button>
                <button type="button" onClick={() => setEditingId(null)} className="inline-flex items-center gap-1 rounded-full border bg-white px-3 py-1">
                  <X className="h-3 w-3" /> 取消
                </button>
              </div>
            </div>
          ) : (
            <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2B241E]/12 bg-[#FAF6EE]/80 px-3 py-2 text-xs">
              <div className="min-w-0 flex-1">
                <span className="font-extrabold text-[#2B241E]">{h.title_zh}</span>
                <span className="ml-2 text-[#68594B]">
                  {CATEGORY_LABELS[h.category ?? "companion"]} · {TIME_OF_DAY_LABELS[h.time_of_day ?? "any"]} · {SCHEDULE_RULE_LABELS[h.schedule_rule ?? "daily"]} · +{h.reward_stars}⭐
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button type="button" aria-label={`上移${h.title_zh}`} disabled={busy || idx === 0} onClick={() => move(idx, -1)} className="rounded-lg border bg-white p-1.5 disabled:opacity-35"><ArrowUp className="h-3.5 w-3.5" /></button>
                <button type="button" aria-label={`下移${h.title_zh}`} disabled={busy || idx === habits.length - 1} onClick={() => move(idx, 1)} className="rounded-lg border bg-white p-1.5 disabled:opacity-35"><ArrowDown className="h-3.5 w-3.5" /></button>
                <button type="button" aria-label={`编辑${h.title_zh}`} disabled={busy} onClick={() => startEdit(h)} className="rounded-lg border bg-white p-1.5"><Pencil className="h-3.5 w-3.5" /></button>
                <ConfirmDeleteButton ariaLabel={`归档${h.title_zh}`} onConfirmDelete={() => void onArchive(h.id)} />
              </div>
            </div>
          ),
        )}
      </div>

      {archivedHabits.length > 0 && (
        <div className="mt-1 border-t border-[#2B241E]/12 pt-3">
          <p className="mb-2 text-xs font-extrabold text-[#68594B]">已归档回收站（{archivedHabits.length}）</p>
          <div className="flex flex-wrap gap-2">
            {archivedHabits.map((h) => (
              <div key={h.id} className="inline-flex items-center gap-2 rounded-full border border-dashed border-[#2B241E]/25 bg-white px-3 py-1 text-xs font-bold text-[#68594B]">
                <span>{h.title_zh}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onRestore(h.id)}
                  className="inline-flex items-center gap-0.5 font-extrabold text-[#388660] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" /> 恢复
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

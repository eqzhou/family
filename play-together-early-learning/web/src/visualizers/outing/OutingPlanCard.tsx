import { CheckCircle2, CloudRain, MoonStar, Printer, Star, SunMedium, Trash2 } from "lucide-react";
import { type ReactElement, useState } from "react";
import {
  computeBingoProgress,
  computePackingProgress,
  OUTING_CATEGORY_LABELS,
  TIMELINE_KIND_LABELS,
} from "../../services/outingHelpers";
import { bedtimeParticipant } from "../../services/hubActivities";
import type { ChildProfile } from "../../types/api";
import type { OutingPlan, UpdateOutingPlanReq } from "../../types/outing";

interface Props {
  plan: OutingPlan;
  childrenList: ChildProfile[];
  busy: boolean;
  onPatch: (planId: string, req: UpdateOutingPlanReq) => void;
  onOpenPrint: (plan: OutingPlan) => void;
  onOpenRecap: (plan: OutingPlan) => void;
  onTellBedtime: (plan: OutingPlan, childId: string) => void;
  onDelete: (planId: string) => void;
}

export function OutingPlanCard({
  plan,
  childrenList,
  busy,
  onPatch,
  onOpenPrint,
  onOpenRecap,
  onTellBedtime,
  onDelete,
}: Props): ReactElement {
  const [weatherTab, setWeatherTab] = useState<"sunny" | "rainy">("sunny");
  const [showPacking, setShowPacking] = useState(plan.status === "planned");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const bedtimeId = bedtimeParticipant(childrenList, plan.participant_child_ids);
  const activeWeather = weatherTab === "sunny" ? plan.sunny_plan : plan.rainy_plan;
  const bingoProg = computeBingoProgress(plan.bingo_items);
  const packProg = computePackingProgress(plan.packing_items);
  const participantNames = plan.participant_child_ids
    .map((cid) => childrenList.find((c) => c.id === cid)?.display_name)
    .filter((name): name is string => Boolean(name));

  const toggleBingo = (taskId: string) => {
    const next = plan.bingo_items.map((it) => (it.id === taskId ? { ...it, done: !it.done } : it));
    onPatch(plan.id, { bingo_items: next });
  };

  const togglePacking = (itemId: string) => {
    const next = plan.packing_items.map((it) =>
      it.id === itemId ? { ...it, checked: !it.checked } : it,
    );
    onPatch(plan.id, { packing_items: next });
  };

  return (
    <article
      className={`paper-card flex flex-col gap-4 rounded-3xl border-2 p-5 ${
        plan.status === "completed"
          ? "border-[#388660]/45 bg-gradient-to-br from-[#F4FBF6] to-[#FFFDF8]"
          : "border-[#2B241E]/18 bg-[#FFFDF8]"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold">
            <span className="rounded-full bg-[#FEF6E0] px-2.5 py-0.5 text-[#7D520A]">
              {OUTING_CATEGORY_LABELS[plan.category]}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 ${
                plan.status === "completed"
                  ? "bg-[#DDF2E5] text-[#225C3E]"
                  : "bg-[#EBF3FA] text-[#1D4E7A]"
              }`}
            >
              {plan.status === "completed" ? "已完成复盘" : "计划中"}
            </span>
            {plan.generated_by === "offline_fallback" && (
              <span className="rounded-full bg-[#F3EAD8] px-2.5 py-0.5 text-[#68594B]">
                离线模板方案
              </span>
            )}
            {plan.generated_by === "ai" && (
              <span className="rounded-full bg-[#E5DCFA] px-2.5 py-0.5 text-[#4C328A]">
                AI 定制
              </span>
            )}
          </div>
          <h3 className="mt-1.5 text-lg font-extrabold text-[#2B241E]">{plan.title_zh}</h3>
          <p className="text-xs font-semibold text-[#68594B]">
            {plan.planned_date}
            {plan.place_name_zh ? ` · ${plan.place_name_zh}` : ""}
            {participantNames.length > 0 ? ` · 同行：${participantNames.join("、")}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {plan.bingo_items.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenPrint(plan)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#2B241E]/20 bg-white px-3 py-1.5 text-xs font-extrabold text-[#2B241E]"
            >
              <Printer className="h-3.5 w-3.5" /> 打印 BINGO
            </button>
          )}
          {plan.status === "planned" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onOpenRecap(plan)}
              className="inline-flex items-center gap-1 rounded-xl bg-[#D89216] px-3 py-1.5 text-xs font-extrabold text-white disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> 复盘打卡 +2⭐
            </button>
          ) : bedtimeId && (
            <button
              type="button"
              onClick={() => onTellBedtime(plan, bedtimeId)}
              className="inline-flex items-center gap-1 rounded-xl bg-[#4C368A] px-3 py-1.5 text-xs font-extrabold text-white"
            >
              <MoonStar className="h-3.5 w-3.5" /> 讲成晚安故事
            </button>
          )}
        </div>
      </div>

      {/* Sunny / Rainy dual itinerary */}
      {(plan.sunny_plan.timeline.length > 0 || plan.rainy_plan.timeline.length > 0) && (
        <div className="rounded-2xl border border-[#2B241E]/12 bg-[#FAF6EE] p-3.5">
          <div className="mb-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={weatherTab === "sunny"}
              onClick={() => setWeatherTab("sunny")}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold ${
                weatherTab === "sunny"
                  ? "bg-[#FCE8B2] text-[#7D520A]"
                  : "bg-white text-[#68594B]"
              }`}
            >
              <SunMedium className="h-3.5 w-3.5" /> 晴天方案
            </button>
            <button
              type="button"
              aria-pressed={weatherTab === "rainy"}
              onClick={() => setWeatherTab("rainy")}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold ${
                weatherTab === "rainy"
                  ? "bg-[#D8E9FA] text-[#1D4E7A]"
                  : "bg-white text-[#68594B]"
              }`}
            >
              <CloudRain className="h-3.5 w-3.5" /> 雨天备选
            </button>
          </div>
          {activeWeather.title_zh && (
            <p className="text-xs font-extrabold text-[#2B241E]">{activeWeather.title_zh}</p>
          )}
          {activeWeather.summary_zh && (
            <p className="mt-0.5 text-xs font-medium text-[#68594B]">{activeWeather.summary_zh}</p>
          )}
          <ol className="mt-2.5 space-y-1.5">
            {activeWeather.timeline.map((slot, idx) => (
              <li
                key={`${weatherTab}-${idx}`}
                className="flex flex-wrap items-start gap-2 rounded-xl bg-white px-3 py-2 text-xs"
              >
                <span className="shrink-0 font-extrabold text-[#388660]">{slot.time_slot}</span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                    slot.kind === "nap"
                      ? "bg-[#EBE5F8] text-[#4C368A]"
                      : slot.kind === "meal"
                        ? "bg-[#FCE8B2] text-[#7D520A]"
                        : "bg-[#EDF9F2] text-[#225C3E]"
                  }`}
                >
                  {TIMELINE_KIND_LABELS[slot.kind]}
                </span>
                <div className="min-w-0 flex-1">
                  <span className="font-extrabold text-[#2B241E]">{slot.title_zh}</span>
                  {slot.detail_zh && (
                    <p className="mt-0.5 text-[11px] font-medium text-[#68594B]">{slot.detail_zh}</p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* BINGO scavenger hunt */}
      {plan.bingo_items.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-extrabold text-[#2B241E]">
            零屏寻宝 BINGO（{bingoProg.done}/{bingoProg.total}）
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {plan.bingo_items.map((item) => (
              <label
                key={item.id}
                className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                  item.done
                    ? "border-[#388660]/45 bg-[#EDF9F2] text-[#225C3E]"
                    : "border-[#2B241E]/12 bg-white text-[#2B241E]"
                }`}
              >
                <input
                  type="checkbox"
                  checked={item.done}
                  disabled={busy}
                  onChange={() => toggleBingo(item.id)}
                  className="mt-0.5"
                />
                <span className="min-w-0 flex-1">
                  <span className={`font-extrabold ${item.done ? "line-through" : ""}`}>
                    {item.task_zh}
                  </span>
                  <span className="ml-1.5 rounded-full bg-[#FAF5EB] px-1.5 py-0.5 text-[10px] font-bold text-[#68594B]">
                    {item.skill_tag}
                  </span>
                  {item.hint_zh && (
                    <span className="block text-[11px] font-medium text-[#68594B]">
                      {item.hint_zh}
                    </span>
                  )}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Packing checklist */}
      {plan.packing_items.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowPacking((v) => !v)}
            className="text-xs font-extrabold text-[#2F72B0] hover:underline"
          >
            {showPacking ? "收起" : "展开"}行前打包清单（{packProg.checked}/{packProg.total}）
          </button>
          {showPacking && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {plan.packing_items.map((item) => (
                <label
                  key={item.id}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                    item.checked
                      ? "border-[#388660]/40 bg-[#EDF9F2] text-[#225C3E] line-through"
                      : "border-[#2B241E]/15 bg-white text-[#2B241E]"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={item.checked}
                    disabled={busy}
                    onChange={() => togglePacking(item.id)}
                  />
                  {item.label_zh}
                  {item.essential && !item.checked && <span className="text-[#D96B43]">*</span>}
                </label>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Completed recap summary */}
      {plan.status === "completed" && (
        <div className="rounded-2xl border border-[#388660]/30 bg-white p-3.5 text-xs">
          <div className="flex flex-wrap items-center gap-2 font-extrabold text-[#7D520A]">
            <span className="inline-flex items-center gap-0.5">
              <Star className="h-3.5 w-3.5 fill-[#D89216] text-[#D89216]" />
              评分 {plan.review_rating ?? 5}/5
            </span>
            {plan.completed_at && (
              <span className="text-[#68594B]">· {plan.completed_at.slice(0, 10)} 复盘</span>
            )}
          </div>
          {plan.review_quote_zh && (
            <p className="mt-1 font-bold text-[#225C3E]">童言金句：“{plan.review_quote_zh}”</p>
          )}
          {plan.review_notes_zh && (
            <p className="mt-1 font-medium text-[#43372C]">{plan.review_notes_zh}</p>
          )}
          {plan.review_photos.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {plan.review_photos.map((url, idx) => (
                <img
                  key={url}
                  src={url}
                  alt={`出游照片 ${idx + 1}`}
                  className="h-16 w-16 rounded-xl border border-[#2B241E]/15 object-cover"
                />
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex justify-end border-t border-[#2B241E]/10 pt-2">
        {confirmDelete ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setConfirmDelete(false);
                onDelete(plan.id);
              }}
              className="rounded-lg bg-[#D96B43] px-3 py-1 text-xs font-extrabold text-white"
            >
              确认删除计划
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="rounded-lg border border-[#2B241E]/20 px-2.5 py-1 text-xs font-bold text-[#68594B]"
            >
              取消
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold text-[#68594B] hover:text-[#D96B43]"
          >
            <Trash2 className="h-3.5 w-3.5" /> 删除
          </button>
        )}
      </div>
    </article>
  );
}

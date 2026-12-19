import { Baby, Car, CloudRain, Compass, Pencil, Trash2 } from "lucide-react";
import { type ReactElement, useState } from "react";
import { OUTING_SETTING_LABELS } from "../../services/outingHelpers";
import type { OutingPlace } from "../../types/outing";

interface Props {
  place: OutingPlace;
  busy: boolean;
  onEdit: (place: OutingPlace) => void;
  onDelete: (placeId: string) => void;
  onPlanHere: (place: OutingPlace) => void;
}

export function OutingPlaceCard({
  place,
  busy,
  onEdit,
  onDelete,
  onPlanHere,
}: Props): ReactElement {
  const [confirming, setConfirming] = useState(false);

  return (
    <article className="paper-card flex flex-col justify-between gap-3 rounded-3xl border-2 border-[#2B241E]/15 bg-[#FFFDF8] p-4 sm:p-5">
      <div className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-base font-extrabold text-[#2B241E]">{place.name_zh}</h3>
            <p className="mt-0.5 text-xs font-bold text-[#68594B]">
              {OUTING_SETTING_LABELS[place.setting_type]} · 适龄 {place.min_age}–{place.max_age} 岁 ·
              已去过 {place.visited_count} 次
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FEF6E0] px-2.5 py-1 text-xs font-extrabold text-[#7D520A]">
            <Car className="h-3.5 w-3.5" /> {place.drive_minutes} 分钟
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5 text-[11px] font-extrabold">
          {place.rain_friendly && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF3FA] px-2.5 py-0.5 text-[#1D4E7A]">
              <CloudRain className="h-3 w-3" /> 雨天可用
            </span>
          )}
          {place.stroller_friendly && (
            <span className="rounded-full bg-[#EDF9F2] px-2.5 py-0.5 text-[#225C3E]">推车友好</span>
          )}
          {place.nursing_room && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F8DAE8] px-2.5 py-0.5 text-[#832853]">
              <Baby className="h-3 w-3" /> 有母婴室
            </span>
          )}
          {place.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-[#FAF5EB] px-2.5 py-0.5 text-[#5C4E41] ring-1 ring-[#2B241E]/10"
            >
              {tag}
            </span>
          ))}
        </div>

        {place.reservation_tip_zh && (
          <p className="rounded-xl bg-[#FAF6EE] px-3 py-1.5 text-xs font-semibold text-[#43372C]">
            预约提示：{place.reservation_tip_zh}
          </p>
        )}
        {place.pitfall_notes_zh && (
          <p className="rounded-xl bg-[#FFF5EE] px-3 py-1.5 text-xs font-semibold text-[#9C441F]">
            避坑笔记：{place.pitfall_notes_zh}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2B241E]/10 pt-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => onPlanHere(place)}
          className="inline-flex items-center gap-1 rounded-full bg-[#388660] px-3.5 py-1.5 text-xs font-extrabold text-white disabled:opacity-50"
        >
          <Compass className="h-3.5 w-3.5" /> 用此地生成行程
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label={`编辑去处${place.name_zh}`}
            disabled={busy}
            onClick={() => onEdit(place)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#2B241E]/18 bg-white text-[#68594B] hover:text-[#2B241E]"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          {confirming ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setConfirming(false);
                  onDelete(place.id);
                }}
                className="rounded-lg bg-[#D96B43] px-2.5 py-1 text-xs font-extrabold text-white"
              >
                确认删除
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="rounded-lg border border-[#2B241E]/20 px-2 py-1 text-xs font-bold text-[#68594B]"
              >
                取消
              </button>
            </>
          ) : (
            <button
              type="button"
              aria-label={`删除去处${place.name_zh}`}
              disabled={busy}
              onClick={() => setConfirming(true)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D96B43]/30 bg-white text-[#D96B43]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

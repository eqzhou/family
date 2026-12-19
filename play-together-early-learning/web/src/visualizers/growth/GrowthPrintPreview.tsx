import { Printer } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { GrowthAlbumResponse } from "../../types/companion";
import "../../styles/print.css";

interface Props {
  album: GrowthAlbumResponse;
  onClose: () => void;
}

export function GrowthPrintPreview({ album, onClose }: Props): ReactElement {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const filtered = useMemo(() => {
    return album.entries.filter((entry) => {
      if (startDate && entry.occurred_date < startDate) return false;
      if (endDate && entry.occurred_date > endDate) return false;
      return true;
    });
  }, [album.entries, startDate, endDate]);

  const counts = useMemo(() => {
    const out = { milestone: 0, artwork: 0, storybook: 0, skill: 0, moment: 0 };
    for (const e of filtered) {
      if (e.kind === "milestone") out.milestone += 1;
      else if (e.kind === "artwork") out.artwork += 1;
      else if (e.kind === "storybook") out.storybook += 1;
      else if (e.kind === "skill_badge" || e.kind === "wish_redeemed") out.skill += 1;
      else if (e.kind === "family_moment") out.moment += 1;
    }
    return out;
  }, [filtered]);

  return createPortal(
    <section
      role="dialog"
      aria-modal="true"
      aria-label="成长纪念册 A4 打印预览"
      className="growth-print-preview fixed inset-0 z-50 overflow-auto bg-[#FAF5EB] p-6"
    >
      <div className="no-print mx-auto mb-5 flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2B241E]/20 bg-white p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <label className="inline-flex items-center gap-1">
            起始
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-[#2B241E]/25 px-2 py-1"
            />
          </label>
          <label className="inline-flex items-center gap-1">
            截止
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-[#2B241E]/25 px-2 py-1"
            />
          </label>
          <span className="text-[#68594B]">共入选 {filtered.length} 条足迹</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            autoFocus
            className="rounded-xl border border-[#2B241E]/25 bg-white px-4 py-2 text-sm font-bold text-[#2B241E]"
          >
            关闭预览
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#388660] px-4 py-2 text-sm font-bold text-white"
          >
            <Printer className="h-4 w-4" /> 打印纪念册 / PDF
          </button>
        </div>
      </div>

      <div className="mx-auto flex max-w-3xl flex-col gap-5">
        <article className="growth-print-cover flex flex-col items-center justify-center rounded-3xl border-2 border-[#2B241E] bg-white px-8 py-14 text-center text-[#111]">
          <p className="rounded-full bg-[#FEF6E0] px-4 py-1 text-xs font-extrabold text-[#7D520A]">
            小脚印 · 家庭成长珍藏纪念册
          </p>
          <h1 className="mt-4 text-3xl font-extrabold">{album.child_name}的成长足迹</h1>
          <p className="mt-2 text-sm font-semibold text-[#68594B]">
            区间：{startDate || "最早"} ～ {endDate || "至今"}
          </p>
          <div className="mt-8 grid w-full max-w-lg grid-cols-2 gap-3 text-sm font-extrabold sm:grid-cols-3">
            <div className="rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] p-3">里程碑 {counts.milestone}</div>
            <div className="rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] p-3">水彩画 {counts.artwork}</div>
            <div className="rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] p-3">绘本 {counts.storybook}</div>
            <div className="rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] p-3">勋章心愿 {counts.skill}</div>
            <div className="rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] p-3">家庭高光 {counts.moment}</div>
            <div className="rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] p-3">总计 {filtered.length}</div>
          </div>
          {(album.body_growth.latest_height_cm !== null || album.body_growth.latest_weight_kg !== null) && (
            <p className="mt-6 text-sm font-bold text-[#225C3E]">
              最新测量：{album.body_growth.latest_height_cm !== null ? `${album.body_growth.latest_height_cm} cm` : ""}
              {album.body_growth.latest_height_cm !== null && album.body_growth.latest_weight_kg !== null ? " · " : ""}
              {album.body_growth.latest_weight_kg !== null ? `${album.body_growth.latest_weight_kg} kg` : ""}
            </p>
          )}
        </article>

        <div className="flex flex-col gap-3">
          {filtered.map((entry) => (
            <article
              key={`print-${entry.id}`}
              className="growth-print-card flex items-start gap-4 rounded-2xl border border-[#2B241E]/25 bg-white p-4 text-[#111]"
            >
              {entry.image_url && (
                <img
                  src={entry.image_url}
                  alt={entry.title_zh}
                  className="h-24 w-24 shrink-0 rounded-xl border border-[#2B241E]/15 object-cover"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#68594B]">
                  <span className="rounded-full bg-[#FEF6E0] px-2 py-0.5 text-[#7D520A]">{entry.badge_zh}</span>
                  <span>{entry.occurred_date}</span>
                  {entry.child_age_label_zh && <span>· {entry.child_age_label_zh}</span>}
                </div>
                <h2 className="mt-1 text-base font-extrabold">{entry.title_zh}</h2>
                {entry.subtitle_zh && (
                  <p className="mt-0.5 text-xs font-semibold leading-relaxed text-[#43372C]">
                    {entry.subtitle_zh}
                  </p>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>,
    document.body,
  );
}

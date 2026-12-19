import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useMemo, useState } from "react";
import { apiClient } from "../../services/apiClient";
import type { FamilyHistoryResponse } from "../../types/companion";
import { InlineRetryCard } from "../InlineRetryCard";
import { TokenIllustration } from "../SvgIcons";
import { MOOD_EMOJI_MAP, ROLE_BADGE_MAP } from "./familyMeta";

interface Props {
  childId: string;
  initialMonth: string;
}

function shiftMonth(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split("-").map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
}

export function FamilyHistoryWall({ childId, initialMonth }: Props): ReactElement {
  const [month, setMonth] = useState(initialMonth.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState("");
  const [history, setHistory] = useState<FamilyHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiClient.getFamilyHistory(childId, month);
      setHistory(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "陪伴回忆墙加载失败");
    } finally {
      setLoading(false);
    }
  }, [childId, month]);

  useEffect(() => {
    setSelectedDate("");
    void load();
  }, [load]);

  const calendarCells = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    const firstDay = new Date(y, m - 1, 1);
    const leadingBlanks = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(y, m, 0).getDate();
    const byDate = new Map((history?.days ?? []).map((d) => [d.date_iso, d]));
    const cells: Array<{ key: string; day: number | null; iso: string; count: number; hasPhoto: boolean }> = [];
    for (let i = 0; i < leadingBlanks; i += 1) {
      cells.push({ key: `blank-${i}`, day: null, iso: "", count: 0, hasPhoto: false });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${month}-${String(d).padStart(2, "0")}`;
      const info = byDate.get(iso);
      cells.push({
        key: iso,
        day: d,
        iso,
        count: info?.checked_count ?? 0,
        hasPhoto: Boolean(info?.has_photo),
      });
    }
    return cells;
  }, [month, history?.days]);

  const visibleEntries = useMemo(() => {
    const list = history?.entries ?? [];
    return selectedDate ? list.filter((e) => e.checkin_date === selectedDate) : list;
  }, [history?.entries, selectedDate]);

  return (
    <section className="flex flex-col gap-4">
      <div className="paper-card flex flex-col gap-3 rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-1.5 text-base font-extrabold text-[#2B241E]">
            <CalendarDays className="h-4 w-4 text-[#388660]" />
            陪伴月历 · 点击日期钻取回忆
          </h2>
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              aria-label="上个月"
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
              className="rounded-lg border border-[#2B241E]/20 bg-white p-1.5"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-20 text-center text-sm font-extrabold text-[#2B241E]">{month}</span>
            <button
              type="button"
              aria-label="下个月"
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
              className="rounded-lg border border-[#2B241E]/20 bg-white p-1.5"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[#68594B]">
          {["一", "二", "三", "四", "五", "六", "日"].map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {calendarCells.map((cell) =>
            cell.day === null ? (
              <div key={cell.key} />
            ) : (
              <button
                key={cell.key}
                type="button"
                aria-pressed={selectedDate === cell.iso}
                onClick={() => setSelectedDate((prev) => (prev === cell.iso ? "" : cell.iso))}
                className={`flex min-h-11 flex-col items-center justify-center rounded-xl border text-xs font-extrabold transition ${
                  selectedDate === cell.iso
                    ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
                    : cell.count > 0
                      ? "border-[#388660]/40 bg-[#EDF9F2] text-[#225C3E]"
                      : "border-[#2B241E]/10 bg-white text-[#7A6B5C]"
                }`}
              >
                <span>{cell.day}</span>
                {cell.count > 0 && (
                  <span className="text-[10px]">
                    ★{cell.count}
                    {cell.hasPhoto ? "📷" : ""}
                  </span>
                )}
              </button>
            ),
          )}
        </div>

        {selectedDate && (
          <div className="flex items-center justify-between rounded-xl bg-[#FEF6E0] px-3 py-1.5 text-xs font-extrabold text-[#7D520A]">
            <span>已筛选：{selectedDate} 的陪伴记录（{visibleEntries.length} 条）</span>
            <button
              type="button"
              onClick={() => setSelectedDate("")}
              className="inline-flex items-center gap-0.5 rounded-full bg-white px-2 py-0.5 text-[11px]"
            >
              <X className="h-3 w-3" /> 显示整月
            </button>
          </div>
        )}
      </div>

      {error ? (
        <InlineRetryCard message={error} onRetry={() => void load()} retryLabel="重试加载回忆墙" />
      ) : loading ? (
        <p className="py-8 text-center text-sm font-bold text-[#68594B]">正在翻开 {month} 的陪伴回忆…</p>
      ) : visibleEntries.length === 0 ? (
        <div className="paper-card rounded-3xl p-8 text-center text-sm font-bold text-[#68594B]">
          这一时段还没有打卡回忆，去今日打卡页记下第一个温暖瞬间吧！
        </div>
      ) : (
        <div className="columns-1 gap-4 space-y-4 sm:columns-2">
          {visibleEntries.map((entry) => (
            <article
              key={entry.id}
              className="paper-card break-inside-avoid rounded-3xl border border-[#2B241E]/15 bg-[#FFFDF8] p-4"
            >
              {entry.photo_url && (
                <img
                  src={entry.photo_url}
                  alt={entry.habit_title_zh}
                  className="mb-3 w-full rounded-2xl border border-[#2B241E]/12 object-cover"
                />
              )}
              <div className="flex items-start gap-2.5">
                <TokenIllustration iconKey={entry.icon_key} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[#68594B]">
                    <span>{entry.checkin_date}</span>
                    <span className="rounded-full bg-[#EDF9F2] px-2 py-0.5 text-[#225C3E]">
                      {ROLE_BADGE_MAP[entry.companion_role]}
                    </span>
                    {entry.mood_tag && <span>{MOOD_EMOJI_MAP[entry.mood_tag] ?? ""}</span>}
                  </div>
                  <h3 className="mt-0.5 text-sm font-extrabold text-[#2B241E]">
                    {entry.habit_title_zh}
                  </h3>
                  {entry.note_zh && (
                    <p className="mt-1 text-xs font-semibold leading-relaxed text-[#43372C]">
                      {entry.note_zh}
                    </p>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

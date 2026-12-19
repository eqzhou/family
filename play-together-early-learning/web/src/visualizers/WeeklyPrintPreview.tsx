import { CalendarDays, Printer, Sparkles, Utensils } from "lucide-react";
import type { ReactElement } from "react";
import { createPortal } from "react-dom";
import { formatLearningDuration } from "../services/historyTrend";
import { describeWeekDelta, formatWeekRange } from "../services/weeklySummaryUi";
import type { WeeklyGrowthSummary } from "../types/api";
import "../styles/print.css";

interface Props {
  summary: WeeklyGrowthSummary;
  onClose: () => void;
}

export function WeeklyPrintPreview({ summary, onClose }: Props): ReactElement {
  const delta = describeWeekDelta(summary.elapsed_delta_seconds, summary.prev_week_elapsed_seconds);

  return createPortal(
    <section
      role="dialog"
      aria-modal="true"
      aria-label="成长周报 A4 打印预览"
      className="weekly-print-preview fixed inset-0 z-50 overflow-auto bg-[#FAF5EB] p-6"
    >
      <div className="no-print mx-auto mb-4 flex max-w-3xl flex-wrap items-center gap-3">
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
          <Printer className="h-4 w-4" /> 打印周报 / 导出 PDF
        </button>
        <p className="w-full text-xs font-semibold text-[#68594B]">
          仅打印本周成长周报单页内容，隐藏家长控制台其余区域。
        </p>
      </div>

      <article className="weekly-print-page mx-auto flex max-w-3xl flex-col gap-4 rounded-2xl border-2 border-[#2B241E] bg-white p-8 text-[#111111]">
        <header className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-[#2B241E] pb-3">
          <div>
            <h1 className="inline-flex items-center gap-2 text-2xl font-extrabold">
              <CalendarDays className="h-5 w-5 text-[#388660]" />
              {summary.child_name}的本周成长周报
            </h1>
            <p className="mt-1 text-sm font-semibold text-[#68594B]">
              {formatWeekRange(summary.week_start, summary.week_end)} · {delta.text}
            </p>
          </div>
        </header>

        <div className="grid grid-cols-4 gap-3 text-center">
          <div className="rounded-xl border border-[#2B241E]/20 bg-[#FAF6EE] p-2.5">
            <p className="text-[11px] font-bold text-[#68594B]">本周活跃</p>
            <p className="text-base font-extrabold">{summary.active_days} / 7 天</p>
          </div>
          <div className="rounded-xl border border-[#2B241E]/20 bg-[#FAF6EE] p-2.5">
            <p className="text-[11px] font-bold text-[#68594B]">专注时长</p>
            <p className="text-base font-extrabold">
              {formatLearningDuration(summary.total_elapsed_seconds)}
            </p>
          </div>
          <div className="rounded-xl border border-[#2B241E]/20 bg-[#FAF6EE] p-2.5">
            <p className="text-[11px] font-bold text-[#68594B]">微闯关完成</p>
            <p className="text-base font-extrabold">{summary.total_completed_missions} 轮</p>
          </div>
          <div className="rounded-xl border border-[#2B241E]/20 bg-[#FAF6EE] p-2.5">
            <p className="text-[11px] font-bold text-[#68594B]">到期复习</p>
            <p className="text-base font-extrabold">
              {summary.due_review_count > 0 ? `${summary.due_review_count} 项` : "已巩固"}
            </p>
          </div>
        </div>

        <section className="rounded-xl border border-[#2B241E]/20 p-4">
          <h2 className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#225C3E]">
            <Sparkles className="h-4 w-4" /> 本周成长亮点
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm font-semibold">
            {summary.highlights_zh.map((line, idx) => (
              <li key={`wh-${idx}`}>{line}</li>
            ))}
          </ul>
        </section>

        {summary.developmental_domains && summary.developmental_domains.length > 0 && (
          <section className="rounded-xl border border-[#2B241E]/20 p-4">
            <h2 className="text-sm font-extrabold text-[#225C3E]">全人五维发展均衡度</h2>
            <div className="mt-2 grid grid-cols-5 gap-2">
              {summary.developmental_domains.map((dom) => (
                <div
                  key={dom.domain_key}
                  className="rounded-lg border border-[#2B241E]/20 p-2 text-xs"
                >
                  <p className="font-extrabold">
                    {dom.title_zh} {dom.active ? "●" : "○"}
                  </p>
                  <p className="mt-1 text-[11px] text-[#43372C]">{dom.summary_zh}</p>
                </div>
              ))}
            </div>
            {summary.balance_tip_zh && (
              <p className="mt-2 text-xs font-semibold text-[#225C3E]">🌿 {summary.balance_tip_zh}</p>
            )}
          </section>
        )}

        <section className="rounded-xl border border-[#2B241E]/20 p-4">
          <h2 className="text-sm font-extrabold text-[#9C441F]">下周巩固建议</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm font-semibold">
            {summary.next_week_focus_zh.map((line, idx) => (
              <li key={`wf-${idx}`}>{line}</li>
            ))}
          </ul>
        </section>

        {summary.dinner_table_prompt_zh && (
          <footer className="flex items-start gap-2 rounded-xl bg-[#FAF6EE] p-3 text-sm font-semibold">
            <Utensils className="mt-0.5 h-4 w-4 shrink-0 text-[#388660]" />
            <span>{summary.dinner_table_prompt_zh}</span>
          </footer>
        )}
      </article>
    </section>,
    document.body,
  );
}

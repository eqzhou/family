import { BarChart3, RefreshCcw, ScrollText } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../services/apiClient";
import {
  buildGrowthBars,
  formatLearningDuration,
  formatReportDate,
  summarizeGrowth,
} from "../services/historyTrend";
import type { ChildHistoryResponse } from "../types/api";
import { InlineRetryCard } from "./InlineRetryCard";

interface Props {
  childId: string;
  childName: string;
}

export function ChildGrowthTrendPanel({ childId, childName }: Props): ReactElement {
  const [history, setHistory] = useState<ChildHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showReports, setShowReports] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiClient.getChildHistory(childId, 14);
      setHistory(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "成长趋势加载失败");
    } finally {
      setLoading(false);
    }
  }, [childId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <InlineRetryCard message={error} onRetry={() => void load()} retryLabel="重新读取成长趋势" />
    );
  }
  if (loading || !history) {
    return <p className="text-sm font-bold text-[#68594B]">正在汇总近 14 天成长数据...</p>;
  }

  const summary = summarizeGrowth(history);
  const bars = buildGrowthBars(history.sessions);

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE]/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#2B241E]">
          <BarChart3 className="h-4 w-4 text-[#388660]" /> {childName}近 14 天成长趋势
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1 rounded-lg border border-[#2B241E]/25 bg-white px-2 py-1 text-xs font-bold"
        >
          <RefreshCcw className="h-3 w-3" /> 刷新
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-white px-2.5 py-1.5">
          <p className="text-[11px] font-bold text-[#68594B]">总学习时长</p>
          <p className="text-sm font-extrabold text-[#2B241E]">
            {formatLearningDuration(summary.totalElapsedSeconds)}
          </p>
        </div>
        <div className="rounded-xl bg-white px-2.5 py-1.5">
          <p className="text-[11px] font-bold text-[#68594B]">完成任务</p>
          <p className="text-sm font-extrabold text-[#2B241E]">
            {summary.totalCompletedMissions} 个
          </p>
        </div>
        <div className="rounded-xl bg-white px-2.5 py-1.5">
          <p className="text-[11px] font-bold text-[#68594B]">活跃天数</p>
          <p className="text-sm font-extrabold text-[#2B241E]">{summary.activeDays} / 14 天</p>
        </div>
      </div>

      <div className="flex h-24 items-end gap-1 rounded-xl bg-white px-2 py-2">
        {bars.map((bar) => (
          <div
            key={bar.date}
            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-0.5"
            title={`${bar.date} · ${bar.minutes} 分钟 · ${bar.completedMissions} 个任务`}
          >
            <div
              className={`w-full rounded-t ${
                bar.heightPercent > 0 ? "bg-[#388660]/75" : "bg-[#2B241E]/10"
              }`}
              style={{ height: `${bar.heightPercent * 0.7}px`, minHeight: 2 }}
            />
            <span className="w-full truncate text-center text-[9px] font-semibold text-[#68594B]">
              {bar.label}
            </span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#68594B]">
          柱高按每日学习分钟数归一，悬停可看当天任务数。
        </span>
        <button
          type="button"
          onClick={() => setShowReports((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#2B241E]/25 bg-white px-2.5 py-1 text-xs font-bold"
        >
          <ScrollText className="h-3.5 w-3.5" />
          {showReports ? "收起历史战报" : `查看历史战报（${history.reports.length}）`}
        </button>
      </div>

      {showReports && (
        <div className="flex flex-col gap-2">
          {history.reports.length === 0 ? (
            <p className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#68594B]">
              近 14 天暂无历史战报，完成一轮学习后会自动生成。
            </p>
          ) : (
            history.reports.map((report) => (
              <div key={report.report_date} className="rounded-xl bg-white p-3">
                <p className="text-xs font-bold text-[#68594B]">
                  {formatReportDate(report.report_date)}
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-[#2B241E]">
                  {report.summary_headline}
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-[#2B241E]">
                  {report.strengths.map((item, idx) => (
                    <li key={`s-${idx}`}>{item}</li>
                  ))}
                  {report.focus_points.map((item, idx) => (
                    <li key={`f-${idx}`} className="font-semibold text-[#D96B43]">
                      关注点：{item}
                    </li>
                  ))}
                </ul>
                {report.dinner_table_prompts.length > 0 && (
                  <p className="mt-1 rounded-lg bg-[#FAF6EE] px-2 py-1 text-xs font-semibold text-[#43372C]">
                    餐桌话题：{report.dinner_table_prompts[0]}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

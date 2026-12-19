import { CalendarDays, Check, Copy, Printer, RefreshCcw, Sparkles, Utensils } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../services/apiClient";
import { formatLearningDuration } from "../services/historyTrend";
import { describeWeekDelta, formatWeekRange } from "../services/weeklySummaryUi";
import type { WeeklyGrowthSummary } from "../types/api";
import { InlineRetryCard } from "./InlineRetryCard";
import { WeeklyPrintPreview } from "./WeeklyPrintPreview";

interface Props {
  childId: string;
}

export function WeeklyGrowthCard({ childId }: Props): ReactElement {
  const [summary, setSummary] = useState<WeeklyGrowthSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const [printOpen, setPrintOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiClient.getChildWeeklySummary(childId);
      setSummary(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "每周成长周报加载失败");
    } finally {
      setLoading(false);
    }
  }, [childId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCopyShare = async () => {
    if (!summary) return;
    setCopyError("");
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summary.share_text_zh);
      } else {
        throw new Error("当前浏览器不支持剪贴板 API");
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopyError("自动复制受限，可长按下方文字或点打印保存周报。");
    }
  };

  if (error) {
    return (
      <InlineRetryCard message={error} onRetry={() => void load()} retryLabel="重新生成本周周报" />
    );
  }
  if (loading || !summary) {
    return <p className="text-sm font-bold text-[#68594B]">正在整理本周成长周报卡片...</p>;
  }

  const delta = describeWeekDelta(summary.elapsed_delta_seconds, summary.prev_week_elapsed_seconds);
  const deltaBadgeClass =
    delta.tone === "up"
      ? "bg-[#DDF2E5] text-[#225C3E]"
      : delta.tone === "down"
        ? "bg-[#FFF5EE] text-[#9C441F]"
        : "bg-[#F3EAD8] text-[#68594B]";

  return (
    <div className="flex flex-col gap-3 rounded-2xl border-2 border-[#388660]/30 bg-gradient-to-br from-[#F4FBF7] via-[#FFFDF8] to-[#FAF6EE] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#2B241E]">
            <CalendarDays className="h-4 w-4 text-[#388660]" />
            本周成长周报（{formatWeekRange(summary.week_start, summary.week_end)}）
          </span>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${deltaBadgeClass}`}>
            {delta.text}
          </span>
        </div>

        <div className="no-print flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopyShare()}
            className="inline-flex items-center gap-1 rounded-lg border border-[#388660]/40 bg-white px-2.5 py-1 text-xs font-extrabold text-[#225C3E] hover:bg-[#EDF9F2]"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "已复制周报" : "复制家庭群周报"}
          </button>
          <button
            type="button"
            onClick={() => setPrintOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2B241E]/20 bg-white px-2.5 py-1 text-xs font-bold text-[#2B241E] hover:bg-[#F3EAD8]"
          >
            <Printer className="h-3.5 w-3.5" /> 打印
          </button>
          <button
            type="button"
            aria-label="刷新周报"
            onClick={() => void load()}
            className="inline-flex items-center rounded-lg border border-[#2B241E]/20 bg-white p-1 text-[#68594B] hover:bg-[#F3EAD8]"
          >
            <RefreshCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {copyError && <p className="text-xs font-semibold text-[#D96B43]">{copyError}</p>}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl bg-white px-2.5 py-2">
          <p className="text-[11px] font-bold text-[#68594B]">本周活跃</p>
          <p className="text-sm font-extrabold text-[#2B241E]">{summary.active_days} / 7 天</p>
        </div>
        <div className="rounded-xl bg-white px-2.5 py-2">
          <p className="text-[11px] font-bold text-[#68594B]">专注时长</p>
          <p className="text-sm font-extrabold text-[#2B241E]">
            {formatLearningDuration(summary.total_elapsed_seconds)}
          </p>
        </div>
        <div className="rounded-xl bg-white px-2.5 py-2">
          <p className="text-[11px] font-bold text-[#68594B]">微闯关完成</p>
          <p className="text-sm font-extrabold text-[#2B241E]">
            {summary.total_completed_missions} 轮
          </p>
        </div>
        <div className="rounded-xl bg-white px-2.5 py-2">
          <p className="text-[11px] font-bold text-[#68594B]">到期复习</p>
          <p
            className={`text-sm font-extrabold ${
              summary.due_review_count > 0 ? "text-[#D96B43]" : "text-[#388660]"
            }`}
          >
            {summary.due_review_count > 0 ? `${summary.due_review_count} 项待巩固` : "全部已巩固"}
          </p>
        </div>
      </div>

      <div className="rounded-xl bg-white/90 p-3">
        <p className="inline-flex items-center gap-1 text-xs font-extrabold text-[#388660]">
          <Sparkles className="h-3.5 w-3.5" /> 本周成长亮点
        </p>
        <ul className="mt-1 list-disc space-y-1 pl-4 text-xs font-semibold leading-relaxed text-[#2B241E]">
          {summary.highlights_zh.map((line, idx) => (
            <li key={`h-${idx}`}>{line}</li>
          ))}
        </ul>
      </div>

      {summary.developmental_domains && summary.developmental_domains.length > 0 && (
        <div className="rounded-xl border border-[#388660]/25 bg-white/95 p-3">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <p className="text-xs font-extrabold text-[#225C3E]">
              全人五维发展均衡度（参照 3–6 岁儿童发展指南）
            </p>
            <span className="text-[11px] font-bold text-[#68594B]">
              已点亮 {summary.developmental_domains.filter((d) => d.active).length} /{" "}
              {summary.developmental_domains.length} 维
            </span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
            {summary.developmental_domains.map((dom) => (
              <div
                key={dom.domain_key}
                className={`rounded-lg border px-2 py-1.5 ${
                  dom.active
                    ? "border-[#388660]/40 bg-[#EDF9F2] text-[#225C3E]"
                    : "border-[#2B241E]/10 bg-[#FAF6EE]/70 text-[#68594B]"
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px] font-extrabold">
                  <span>{dom.title_zh}</span>
                  <span>{dom.active ? "●" : "○"}</span>
                </div>
                <p className="mt-0.5 text-[10px] font-semibold leading-snug">{dom.summary_zh}</p>
              </div>
            ))}
          </div>
          {summary.balance_tip_zh && (
            <p className="mt-2 rounded-lg bg-[#F4FBF7] px-2.5 py-1.5 text-xs font-semibold leading-relaxed text-[#225C3E]">
              🌿 {summary.balance_tip_zh}
            </p>
          )}
        </div>
      )}

      <div className="rounded-xl border border-[#D96B43]/25 bg-[#FFF9F4] p-3">
        <p className="text-xs font-extrabold text-[#9C441F]">下周巩固建议</p>
        <ul className="mt-1 list-disc space-y-1 pl-4 text-xs font-semibold leading-relaxed text-[#43372C]">
          {summary.next_week_focus_zh.map((line, idx) => (
            <li key={`f-${idx}`}>{line}</li>
          ))}
        </ul>
      </div>

      {summary.dinner_table_prompt_zh && (
        <div className="flex items-start gap-1.5 rounded-xl bg-[#FAF6EE] px-3 py-2 text-xs font-semibold text-[#43372C]">
          <Utensils className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#388660]" />
          <span>{summary.dinner_table_prompt_zh}</span>
        </div>
      )}
      {printOpen && <WeeklyPrintPreview summary={summary} onClose={() => setPrintOpen(false)} />}
    </div>
  );
}

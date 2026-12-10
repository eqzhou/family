import type { ChildHistoryResponse, SessionStats } from "../types/api";

export interface GrowthTrendSummary {
  totalElapsedSeconds: number;
  totalCompletedMissions: number;
  activeDays: number;
}

export interface GrowthTrendBar {
  date: string;
  label: string;
  minutes: number;
  completedMissions: number;
  heightPercent: number;
}

const MIN_BAR_BASELINE_MINUTES = 10;

export function summarizeGrowth(history: ChildHistoryResponse | null): GrowthTrendSummary {
  if (!history) return { totalElapsedSeconds: 0, totalCompletedMissions: 0, activeDays: 0 };
  const totals = history.sessions.reduce(
    (acc, day) => {
      acc.totalElapsedSeconds += Math.max(0, day.elapsed_seconds);
      acc.totalCompletedMissions += Math.max(0, day.completed_missions);
      if (day.elapsed_seconds > 0 || day.completed_missions > 0) acc.activeDays += 1;
      return acc;
    },
    { totalElapsedSeconds: 0, totalCompletedMissions: 0, activeDays: 0 },
  );
  return totals;
}

export function formatLearningDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  if (safe < 60) return safe === 0 ? "0 分钟" : "不足 1 分钟";
  const totalMinutes = Math.round(safe / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} 分钟`;
  if (minutes === 0) return `${hours} 小时`;
  return `${hours} 小时 ${minutes} 分钟`;
}

export function formatTrendDate(date: string): string {
  const parsed = Date.parse(`${date}T00:00:00`);
  if (!Number.isFinite(parsed)) return "--";
  const d = new Date(parsed);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function formatReportDate(date: string): string {
  const parsed = Date.parse(`${date}T00:00:00`);
  if (!Number.isFinite(parsed)) return date;
  const d = new Date(parsed);
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

export function buildGrowthBars(
  sessions: SessionStats[],
  baselineMinutes = MIN_BAR_BASELINE_MINUTES,
): GrowthTrendBar[] {
  const minutesList = sessions.map((s) => Math.max(0, s.elapsed_seconds) / 60);
  const peak = Math.max(baselineMinutes, ...minutesList);
  return sessions.map((day, idx) => {
    const minutes = Math.round(minutesList[idx] * 10) / 10;
    return {
      date: day.session_date,
      label: formatTrendDate(day.session_date),
      minutes,
      completedMissions: Math.max(0, day.completed_missions),
      heightPercent:
        minutes <= 0 || peak <= 0 ? 0 : Math.max(6, Math.round((minutes / peak) * 100)),
    };
  });
}
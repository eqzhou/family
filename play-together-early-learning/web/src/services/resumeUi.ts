import type { ResumeCursor, ResumeState } from "../types/api";

export function formatLocalDateKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatRelativeResumeTime(updatedAtIso: string, now: Date = new Date()): string {
  const parsed = new Date(updatedAtIso);
  if (Number.isNaN(parsed.getTime())) return "刚刚";
  const diffMs = Math.max(0, now.getTime() - parsed.getTime());
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 2) return "刚刚";
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHours = Math.floor(diffMin / 60);
  // Count local calendar boundaries, including short and long daylight-saving days.
  const day = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = (day(now) - day(parsed)) / 86_400_000;
  if (diffDays === 0) return `${diffHours} 小时前`;
  if (diffDays === 1) return "昨天";
  if (diffDays <= 7) return `${diffDays} 天前`;
  return `${parsed.getMonth() + 1}月${parsed.getDate()}日`;
}

// Mission timestamps include the server's UTC offset. A saved book is not day-limited.
function sameMissionDay(saved: string, now: Date): boolean {
  if (!Number.isFinite(Date.parse(saved))) return false;
  const offset = saved.match(/(Z|[+-]\d\d:\d\d)$/)?.[0] ?? "+08:00";
  const midnight = Date.parse(`${saved.slice(0, 10)}T00:00:00${offset}`);
  const elapsed = now.getTime() - midnight;
  return elapsed >= 0 && elapsed < 86_400_000;
}

export function describeResume(resume: ResumeState, currentTitle: string, now = new Date()) {
  const { studio, cursor, updated_at: saved } = resume;
  const mission = studio === "math" || studio === "english";
  const changed = mission && !!resume.title_zh && resume.title_zh !== currentTitle;
  const fresh = mission && (cursor.completed === true || changed || !sameMissionDay(saved, now));
  const page = studio === "storybook" || studio === "bedtime_nest";
  const index = readCursorNumber(cursor, mission ? "step_idx" : "page_idx");
  const total = readCursorNumber(cursor, mission ? "total_steps" : "total_pages");
  const position = !fresh && (mission || page) && index !== null && total !== null
    && Number.isInteger(index) && Number.isSafeInteger(total) && index >= 0 && index < total
    ? { current: index + 1, total } : null;
  const detail = changed ? "已切换玩法，来试试新的一组吧"
    : fresh && cursor.completed !== true ? "今天从新的一组开始"
    : (resume.subtitle_zh ?? "").replace(/· 点进再来一组$/, "").trim();
  return {
    action: fresh ? "开始新一组" : page ? (studio === "bedtime_nest" ? "接着听" : "接着读") : "接着玩",
    title: mission ? currentTitle : resume.title_zh || currentTitle,
    detail,
    position,
  };
}

export function readCursorString(cursor: ResumeCursor | undefined, key: string): string {
  const val = cursor?.[key];
  return typeof val === "string" ? val : "";
}

export function readCursorNumber(cursor: ResumeCursor | undefined, key: string): number | null {
  const val = cursor?.[key];
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

export function readCursorStringArray(cursor: ResumeCursor | undefined, key: string): string[] {
  const val = cursor?.[key];
  if (!Array.isArray(val)) return [];
  return val.filter((item): item is string => typeof item === "string" && item.length > 0);
}

export function mergeUniqueShowIds(localIds: string[], remoteIds: string[]): string[] {
  const merged: string[] = [];
  for (const id of [...remoteIds, ...localIds]) {
    if (id && !merged.includes(id)) merged.push(id);
  }
  return merged;
}

export function computeWishProgress(
  availableStars: number,
  costStars: number,
): { pct: number; remaining: number; ready: boolean } {
  const safeCost = Math.max(1, costStars);
  const safeAvail = Math.max(0, availableStars);
  const remaining = Math.max(0, safeCost - safeAvail);
  return {
    pct: Math.min(100, Math.round((safeAvail / safeCost) * 100)),
    remaining,
    ready: safeAvail >= safeCost,
  };
}

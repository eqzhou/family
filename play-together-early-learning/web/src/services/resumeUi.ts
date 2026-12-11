import type { ResumeCursor } from "../types/api";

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
  if (diffHours < 24 && parsed.getDate() === now.getDate()) {
    return `${diffHours} 小时前`;
  }
  const diffDays = Math.max(1, Math.floor(diffMs / 86_400_000));
  if (diffDays === 1) return "昨天";
  if (diffDays <= 7) return `${diffDays} 天前`;
  return `${parsed.getMonth() + 1}月${parsed.getDate()}日`;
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

import type {
  BingoTaskItem,
  OutingCategory,
  OutingPackingTemplate,
  OutingSettingType,
  OutingTimelineKind,
  PackingItem,
} from "../types/outing.ts";

export const OUTING_CATEGORY_LABELS: Record<OutingCategory, string> = {
  water_play: "玩水消暑",
  park: "公园放电",
  museum: "博物馆研学",
  camping: "自然露营",
  custom: "自由主题",
};

export const OUTING_SETTING_LABELS: Record<OutingSettingType, string> = {
  indoor: "室内",
  outdoor: "户外",
  mixed: "室内外兼备",
};

export const TIMELINE_KIND_LABELS: Record<OutingTimelineKind, string> = {
  travel: "出发",
  activity: "探索",
  meal: "用餐",
  nap: "午睡/休息",
  buffer: "缓冲",
};

const OUTING_KEYWORDS_RE =
  /公园|出游|动物园|海洋馆|博物馆|科技馆|野餐|露营|游乐|海边|郊游|爬山|植物园|玩水|农场|展馆|周末去|旅行|踏青/;

export function isOutingWish(wish: { title_zh: string; icon_key?: string }): boolean {
  if (wish.icon_key === "frog" || wish.icon_key === "kite") return true;
  return OUTING_KEYWORDS_RE.test(wish.title_zh);
}

export function inferOutingCategoryFromTitle(title: string): OutingCategory {
  if (/玩水|海边|泳|溪|泼水/.test(title)) return "water_play";
  if (/博物|科技|展馆|海洋馆|绘本馆|美术/.test(title)) return "museum";
  if (/露营|帐篷|农场|草坪|野炊/.test(title)) return "camping";
  return "park";
}

export function computeBingoProgress(items: BingoTaskItem[]): {
  done: number;
  total: number;
  pct: number;
} {
  const total = items.length;
  const done = items.filter((it) => it.done).length;
  return { done, total, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
}

export function computePackingProgress(items: PackingItem[]): {
  checked: number;
  total: number;
  pct: number;
} {
  const total = items.length;
  const checked = items.filter((it) => it.checked).length;
  return { checked, total, pct: total > 0 ? Math.round((checked / total) * 100) : 0 };
}

export function mergeTemplateIntoPacking(
  existing: PackingItem[],
  template: OutingPackingTemplate,
): PackingItem[] {
  const seen = new Set(existing.map((it) => it.label_zh.trim()));
  const additions: PackingItem[] = [];
  for (let idx = 0; idx < template.items.length; idx += 1) {
    const item = template.items[idx];
    const cleanLabel = item.label_zh.trim();
    if (!cleanLabel || seen.has(cleanLabel)) continue;
    seen.add(cleanLabel);
    additions.push({
      id: `pk_${template.category}_${Date.now()}_${idx}`,
      label_zh: cleanLabel,
      essential: item.essential,
      checked: false,
    });
  }
  return [...existing, ...additions];
}

export function formatNextWeekendDate(now = new Date()): string {
  const day = now.getDay(); // 0=Sun..6=Sat
  const offset = day === 6 ? 0 : day === 0 ? 6 : 6 - day;
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, "0");
  const dd = String(target.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function dedupeStringIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids) {
    const clean = raw.trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

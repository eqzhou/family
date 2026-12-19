export interface SymmetryTemplate {
  id: string;
  title: string;
  level: 1 | 2 | 3;
  axis: "vertical" | "horizontal";
  colorHex: string;
  accentHex: string;
  // Vertical: left half (rows x halfCols). Horizontal: top half (halfRows x cols).
  // 0 = empty, 1 = primary color, 2 = accent color
  grid: number[][];
}

export const SYMMETRY_TEMPLATES: readonly SymmetryTemplate[] = [
  // Level 1: Single-color 5x3 vertical
  { id: "heart_l1", title: "❤️ 暖心小红心", level: 1, axis: "vertical", colorHex: "#E04F44", accentHex: "#E04F44", grid: [[0,1,0],[1,1,1],[1,1,1],[0,1,1],[0,0,1]] },
  { id: "pine_l1", title: "🌲 森林小松树", level: 1, axis: "vertical", colorHex: "#388660", accentHex: "#388660", grid: [[0,0,1],[0,1,1],[1,1,1],[0,1,1],[0,0,1]] },
  { id: "diamond_l1", title: "💎 闪亮小钻石", level: 1, axis: "vertical", colorHex: "#3578B8", accentHex: "#3578B8", grid: [[0,0,1],[0,1,1],[1,1,1],[0,1,1],[0,0,1]] },
  { id: "smile_l1", title: "😊 开心机器人", level: 1, axis: "vertical", colorHex: "#8B5CF6", accentHex: "#8B5CF6", grid: [[0,1,1],[1,0,1],[1,1,1],[0,1,0],[1,1,1]] },
  // Level 2: Two-color selectable paint 5x3 vertical
  { id: "butterfly", title: "🦋 双色蝴蝶", level: 2, axis: "vertical", colorHex: "#E46C9A", accentHex: "#F2B01E", grid: [[1,1,0],[1,2,1],[0,1,1],[1,2,1],[1,0,0]] },
  { id: "crown", title: "👑 宝石小皇冠", level: 2, axis: "vertical", colorHex: "#F2B01E", accentHex: "#3578B8", grid: [[1,0,1],[1,1,1],[1,2,1],[1,1,1],[0,0,0]] },
  { id: "rocket", title: "🚀 探索小火箭", level: 2, axis: "vertical", colorHex: "#3578B8", accentHex: "#D96B43", grid: [[0,0,2],[0,1,1],[0,1,2],[1,1,1],[2,0,2]] },
  { id: "castle", title: "🏰 彩虹小城堡", level: 2, axis: "vertical", colorHex: "#D96B43", accentHex: "#388660", grid: [[1,0,1],[1,1,1],[0,1,2],[0,1,1],[0,2,2]] },
  // Level 3: Horizontal water reflection & 6x4 vertical
  { id: "mountain_h", title: "⛰️ 水面山峰倒影", level: 3, axis: "horizontal", colorHex: "#388660", accentHex: "#3578B8", grid: [[0,0,1,1,0,0],[0,1,1,2,1,0],[1,1,2,1,1,1]] },
  { id: "boat_h", title: "⛵ 小船湖面倒影", level: 3, axis: "horizontal", colorHex: "#D96B43", accentHex: "#F2B01E", grid: [[0,0,2,0,0,0],[0,2,2,1,0,0],[1,1,1,1,1,0]] },
  { id: "flower_6x4", title: "🌸 大格太阳花(6×4)", level: 3, axis: "vertical", colorHex: "#E46C9A", accentHex: "#F2B01E", grid: [[0,1,1,0],[1,2,2,1],[1,2,2,2],[0,1,1,2],[0,0,1,1],[0,0,0,1]] },
  { id: "castle_6x4", title: "🏯 大格魔法塔(6×4)", level: 3, axis: "vertical", colorHex: "#3578B8", accentHex: "#D96B43", grid: [[0,0,0,2],[0,0,1,2],[0,1,1,1],[1,1,2,1],[1,1,2,1],[0,1,1,1]] },
];

export function symmetryBadgeKey(childId: string): string {
  return `family_symmetry_badges_v1_${childId}`;
}

export function loadSymmetryBadges(childId: string): string[] {
  try {
    const raw = window.localStorage.getItem(symmetryBadgeKey(childId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function saveSymmetryBadges(childId: string, ids: string[]): void {
  try {
    window.localStorage.setItem(symmetryBadgeKey(childId), JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // Ignore storage quota errors
  }
}

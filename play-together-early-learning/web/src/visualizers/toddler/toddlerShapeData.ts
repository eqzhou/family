import type { ShapeId } from "./ShapeGlyph";

export interface ExtendedShapeDef {
  id: ShapeId;
  name: string;
  shortLabel: string;
  fill: string;
  realLifeEmoji: string;
  realLifeLabel: string;
}

export const EXTENDED_SHAPES: readonly ExtendedShapeDef[] = [
  { id: "circle", name: "圆圆的圆形", shortLabel: "圆形", fill: "#E04F44", realLifeEmoji: "🎡", realLifeLabel: "车轮" },
  { id: "square", name: "方方的正方形", shortLabel: "正方形", fill: "#3578B8", realLifeEmoji: "🍘", realLifeLabel: "方饼干" },
  { id: "triangle", name: "尖尖的三角形", shortLabel: "三角形", fill: "#388660", realLifeEmoji: "🍕", realLifeLabel: "披萨角" },
  { id: "star", name: "闪闪的五角星", shortLabel: "五角星", fill: "#F2B01E", realLifeEmoji: "⭐", realLifeLabel: "小星星" },
  { id: "rectangle", name: "长长的长方形", shortLabel: "长方形", fill: "#8B5CF6", realLifeEmoji: "🚪", realLifeLabel: "大门" },
  { id: "oval", name: "胖胖的椭圆形", shortLabel: "椭圆形", fill: "#F97316", realLifeEmoji: "🥚", realLifeLabel: "鸡蛋" },
  { id: "heart", name: "暖暖的心形", shortLabel: "心形", fill: "#EC4899", realLifeEmoji: "💗", realLifeLabel: "爱心贴纸" },
];

export type PositionId = "on" | "under" | "inside" | "outside" | "front" | "behind";

export interface PositionDef {
  id: PositionId;
  label: string;
  promptZh: string;
}

export const POSITIONS: readonly PositionDef[] = [
  { id: "on", label: "上面", promptZh: "坐在盒子的【上面】" },
  { id: "under", label: "下面", promptZh: "躲在桌子的【下面】" },
  { id: "inside", label: "里面", promptZh: "藏在盒子的【里面】" },
  { id: "outside", label: "外面", promptZh: "站在盒子的【外面】旁边" },
  { id: "front", label: "前面", promptZh: "挡在盒子的【前面】" },
  { id: "behind", label: "后面", promptZh: "露耳朵藏在盒子【后面】" },
];

import type { ShapeId } from "./ShapeGlyph";

export interface ShapeDef {
  id: ShapeId;
  name: string;
  shortLabel: string;
  fill: string;
}

export const SHAPES: readonly ShapeDef[] = [
  { id: "circle", name: "圆圆的圆形", shortLabel: "圆形", fill: "#E04F44" },
  { id: "square", name: "方方的正方形", shortLabel: "正方形", fill: "#3578B8" },
  { id: "triangle", name: "尖尖的三角形", shortLabel: "三角形", fill: "#388660" },
  { id: "star", name: "闪闪的五角星", shortLabel: "五角星", fill: "#F2B01E" },
];

export function shuffleList<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function pickNextShape(
  prevId?: ShapeId,
  rng: () => number = Math.random,
): ShapeDef {
  const candidates = prevId ? SHAPES.filter((s) => s.id !== prevId) : SHAPES;
  const pool = candidates.length > 0 ? candidates : SHAPES;
  const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
  return pool[idx] ?? SHAPES[0];
}

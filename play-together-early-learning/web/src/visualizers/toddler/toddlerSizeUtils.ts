export type MeasureDim = "size" | "length" | "height" | "weight";

export const MEASURE_DIMS: ReadonlyArray<{ key: MeasureDim; label: string }> = [
  { key: "size", label: "大小" },
  { key: "length", label: "长短" },
  { key: "height", label: "高矮" },
  { key: "weight", label: "轻重" },
];

export const SIZE_FRIENDS = [
  { key: "bear", name: "小熊", unit: "只" },
  { key: "duck", name: "小黄鸭", unit: "只" },
  { key: "strawberry", name: "草莓", unit: "颗" },
  { key: "dino", name: "小恐龙", unit: "只" },
  { key: "apple", name: "红苹果", unit: "个" },
] as const;

export const WEIGHT_PAIRS: ReadonlyArray<{
  heavyIcon: string;
  heavyName: string;
  lightIcon: string;
  lightName: string;
}> = [
  { heavyIcon: "bus", heavyName: "大巴士", lightIcon: "strawberry", lightName: "小草莓" },
  { heavyIcon: "dino", heavyName: "大恐龙", lightIcon: "duck", lightName: "小黄鸭" },
  { heavyIcon: "watermelon", heavyName: "大西瓜", lightIcon: "egg", lightName: "小鸡蛋" },
  { heavyIcon: "bear", heavyName: "大棕熊", lightIcon: "rabbit", lightName: "小兔子" },
];

export interface MeasureToken {
  rank: 0 | 1 | 2;
  px: number;
  barPct: number;
  color: string;
}

export const TOKENS_3: readonly MeasureToken[] = [
  { rank: 0, px: 34, barPct: 38, color: "#5DA0D6" },
  { rank: 1, px: 52, barPct: 68, color: "#F2B01E" },
  { rank: 2, px: 70, barPct: 98, color: "#388660" },
];

export const TOKENS_2: readonly MeasureToken[] = [
  { rank: 0, px: 42, barPct: 48, color: "#5DA0D6" },
  { rank: 2, px: 74, barPct: 96, color: "#388660" },
];

export interface OrderRound {
  dim: MeasureDim;
  iconKey: string;
  friendName: string;
  unit: string;
  ascending: boolean;
  tokens: MeasureToken[];
  expectedRanks: Array<0 | 1 | 2>;
}

export function buildOrderRound(dim: MeasureDim, twoItemMode: boolean): OrderRound {
  const friend = SIZE_FRIENDS[Math.floor(Math.random() * SIZE_FRIENDS.length)] ?? SIZE_FRIENDS[0];
  const ascending = Math.random() >= 0.45;
  const base = twoItemMode ? [...TOKENS_2] : [...TOKENS_3];
  const expectedRanks = base
    .map((t) => t.rank)
    .sort((a, b) => (ascending ? a - b : b - a));
  const shuffled = [...base].sort(() => Math.random() - 0.5);
  if (shuffled.every((t, i) => t.rank === expectedRanks[i]) && shuffled.length >= 2) {
    [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
  }
  return {
    dim,
    iconKey: friend.key,
    friendName: friend.name,
    unit: friend.unit,
    ascending,
    tokens: shuffled,
    expectedRanks,
  };
}

export function getMeasurePrompt(round: OrderRound): string {
  const cnt = round.tokens.length;
  if (round.dim === "length") {
    return round.ascending
      ? `左端对齐比长短！按【从短到长】点出 ${cnt} 支彩色铅笔！`
      : `左端对齐比长短！按【从长到短】点出 ${cnt} 支彩色铅笔！`;
  }
  if (round.dim === "height") {
    return round.ascending
      ? `底部对齐比高矮！按【从矮到高】点出 ${cnt} 座积木塔！`
      : `底部对齐比高矮！按【从高到矮】点出 ${cnt} 座积木塔！`;
  }
  return round.ascending
    ? `帮 ${cnt} ${round.unit}${round.friendName}排排队！按【从小到大】，先点最小的！`
    : `帮 ${cnt} ${round.unit}${round.friendName}排排队！按【从大到小】，先点最大的！`;
}

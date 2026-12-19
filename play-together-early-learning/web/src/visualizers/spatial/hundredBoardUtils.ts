export type MysteryLevel = 1 | 2 | 3;

export function pickInteriorHundredCell(exclude?: number): number {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    // Rows 1..8 (11..90) and cols 2..9 (units digit 2..9) guarantee true same-row neighbors.
    const row = Math.floor(Math.random() * 8) + 1;
    const col = Math.floor(Math.random() * 8) + 2;
    const n = row * 10 + col;
    if (n !== exclude) return n;
  }
  return 45;
}

export function buildMysteryChoices(target: number): number[] {
  const shownCross = new Set([target - 10, target - 1, target + 1, target + 10]);
  const swapped = (target % 10) * 10 + Math.floor(target / 10);
  const candidates = [
    target - 9,
    target + 9,
    target - 11,
    target + 11,
    target - 2,
    target + 2,
    swapped,
  ].filter((v) => v >= 1 && v <= 100 && v !== target && !shownCross.has(v));
  const uniqueDistractors = Array.from(new Set(candidates))
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);
  return [target, ...uniqueDistractors].sort((a, b) => a - b);
}

export function buildPuzzleGridCells(
  target: number,
  level: MysteryLevel,
): Array<{ label: string; value: number | null; hidden: boolean; isTarget?: boolean }> {
  // 3x3 cross grid indices: top(1), left(3), center(4), right(5), bottom(7)
  if (level === 2) {
    // Vertical only: ±10 shown
    return [
      { label: "上面(-10)", value: target - 10, hidden: false },
      { label: "", value: null, hidden: true },
      { label: "神秘格", value: target, hidden: false, isTarget: true },
      { label: "", value: null, hidden: true },
      { label: "下面(+10)", value: target + 10, hidden: false },
    ];
  }
  if (level === 3) {
    // T/L puzzle with 3 missing clues (only top + left shown, or top + bottom + blank right/center)
    return [
      { label: "上面(-10)", value: target - 10, hidden: false },
      { label: "左边(-1)", value: target - 1, hidden: false },
      { label: "神秘格", value: target, hidden: false, isTarget: true },
      { label: "缺(+1)", value: target + 1, hidden: true },
      { label: "缺(+10)", value: target + 10, hidden: true },
    ];
  }
  return [
    { label: "上面(-10)", value: target - 10, hidden: false },
    { label: "左边(-1)", value: target - 1, hidden: false },
    { label: "神秘格", value: target, hidden: false, isTarget: true },
    { label: "右边(+1)", value: target + 1, hidden: false },
    { label: "下面(+10)", value: target + 10, hidden: false },
  ];
}

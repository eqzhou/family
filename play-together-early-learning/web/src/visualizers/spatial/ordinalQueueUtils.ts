export interface AnimalItem {
  key: string;
  name: string;
}

export const ANIMAL_POOL: readonly AnimalItem[] = [
  { key: "duck", name: "小黄鸭" },
  { key: "rabbit", name: "小兔子" },
  { key: "dino", name: "小恐龙" },
  { key: "cat", name: "小橘猫" },
  { key: "dog", name: "小狗狗" },
  { key: "bear", name: "小棕熊" },
  { key: "frog", name: "小青蛙" },
  { key: "pig", name: "小粉猪" },
  { key: "fox", name: "小狐狸" },
];

export type QueueLevel = 1 | 2 | 3;

export type ChallengeKind =
  | "pick_nth_left"
  | "pick_nth_right"
  | "pick_first_k"
  | "count_before"
  | "count_behind"
  | "count_between"
  | "pick_neighbor_right"
  | "total_both_sides";

export interface QueueChallenge {
  level: QueueLevel;
  animals: AnimalItem[];
  kind: ChallengeKind;
  targetIdx: number;
  secondIdx?: number;
  countK: number;
  leftRank?: number;
  rightRank?: number;
  promptZh: string;
}

function shuffledAnimals(count = 6): AnimalItem[] {
  return [...ANIMAL_POOL].sort(() => Math.random() - 0.5).slice(0, count);
}

export function createQueueChallenge(level: QueueLevel = 1): QueueChallenge {
  if (level === 2) {
    const animals = shuffledAnimals(7);
    const kinds: ChallengeKind[] = ["count_behind", "count_between", "pick_neighbor_right"];
    const kind = kinds[Math.floor(Math.random() * kinds.length)] ?? "count_behind";
    if (kind === "count_between") {
      const aIdx = Math.floor(Math.random() * 2) + 1;
      const bIdx = aIdx + Math.floor(Math.random() * 3) + 2;
      const safeB = Math.min(animals.length - 1, bIdx);
      const between = safeB - aIdx - 1;
      return {
        level,
        animals,
        kind,
        targetIdx: aIdx,
        secondIdx: safeB,
        countK: between,
        promptZh: `数一数，${animals[aIdx].name} 和 ${animals[safeB].name}【之间】隔着几只小动物？`,
      };
    }
    if (kind === "pick_neighbor_right") {
      const idx = Math.floor(Math.random() * (animals.length - 2)) + 1;
      return {
        level,
        animals,
        kind,
        targetIdx: idx + 1,
        secondIdx: idx,
        countK: 1,
        promptZh: `找邻居！紧挨着 ${animals[idx].name}【右边】的小动物是谁？点一点它！`,
      };
    }
    const idx = Math.floor(Math.random() * 4) + 1;
    const behind = animals.length - 1 - idx;
    return {
      level,
      animals,
      kind: "count_behind",
      targetIdx: idx,
      countK: behind,
      promptZh: `看清楚方向！${animals[idx].name} 的【右边后面】一共有几只小动物？`,
    };
  }

  if (level === 3) {
    const leftRank = Math.floor(Math.random() * 4) + 2;
    const rightRank = Math.floor(Math.random() * 4) + 2;
    const total = leftRank + rightRank - 1;
    const focus = ANIMAL_POOL[Math.floor(Math.random() * ANIMAL_POOL.length)] ?? ANIMAL_POOL[0];
    return {
      level,
      animals: [focus],
      kind: "total_both_sides",
      targetIdx: leftRank - 1,
      countK: total,
      leftRank,
      rightRank,
      promptZh: `小脑筋转起来！${focus.name} 从左数排第 ${leftRank}，从右数排第 ${rightRank}，这一排一共有几只小动物？`,
    };
  }

  const shuffled = shuffledAnimals(6);
  const kinds: ChallengeKind[] = ["pick_nth_left", "pick_nth_right", "pick_first_k", "count_before"];
  const kind = kinds[Math.floor(Math.random() * kinds.length)] ?? "pick_nth_left";
  if (kind === "pick_nth_left") {
    const nth = Math.floor(Math.random() * 5) + 1;
    return { level, animals: shuffled, kind, targetIdx: nth - 1, countK: nth, promptZh: `看清楚方向！从【左边】数，第 ${nth} 只小动物是谁？点一点它！` };
  }
  if (kind === "pick_nth_right") {
    const nth = Math.floor(Math.random() * 4) + 1;
    return { level, animals: shuffled, kind, targetIdx: shuffled.length - nth, countK: nth, promptZh: `转弯看右边！从【右边】数，第 ${nth} 只小动物是谁？点一点它！` };
  }
  if (kind === "pick_first_k") {
    const k = Math.floor(Math.random() * 3) + 2;
    return { level, animals: shuffled, kind, targetIdx: k - 1, countK: k, promptZh: `注意‘几个’和‘第几个’的区别！请把左边【前 ${k} 只】小动物全部点亮！` };
  }
  const idx = Math.floor(Math.random() * 4) + 1;
  return { level, animals: shuffled, kind, targetIdx: idx, countK: idx, promptZh: `找一找${shuffled[idx].name}排在哪里，它的【左边前面】一共有几只小动物？` };
}

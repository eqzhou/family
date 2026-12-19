export interface CoinDenom {
  value: number;
  label: string;
  style: string;
}

export const COIN_DENOMS: readonly CoinDenom[] = [
  { value: 1, label: "1 元", style: "rounded-full bg-[#F6D58E] text-[#2B241E]" },
  { value: 2, label: "2 元", style: "rounded-full bg-[#FCE8D5] text-[#9C441F]" },
  { value: 5, label: "5 元", style: "rounded-xl bg-[#DDF2E5] text-[#225C3E]" },
  { value: 10, label: "10 元", style: "rounded-xl bg-[#DCEAF7] text-[#204E7A]" },
];

export interface ShelfItem {
  id: string;
  iconKey: string;
  name: string;
  price: number;
}

export const BUDGET_SHELF_ITEMS: readonly ShelfItem[] = [
  { id: "egg", iconKey: "egg", name: "小鸡蛋", price: 1 },
  { id: "banana", iconKey: "banana", name: "甜香蕉", price: 2 },
  { id: "strawberry", iconKey: "strawberry", name: "草莓", price: 3 },
  { id: "apple", iconKey: "apple", name: "红苹果", price: 4 },
  { id: "milk", iconKey: "milk", name: "小牛奶", price: 5 },
  { id: "cup", iconKey: "cup", name: "陶瓷杯", price: 6 },
  { id: "duck", iconKey: "duck", name: "小黄鸭", price: 7 },
  { id: "dino", iconKey: "dino", name: "绿恐龙", price: 8 },
  { id: "hat", iconKey: "hat", name: "遮阳帽", price: 9 },
  { id: "kite", iconKey: "kite", name: "小风筝", price: 10 },
];

export function computeMinCoinCount(amount: number, maxDenom = 10): number {
  let rem = Math.max(0, Math.round(amount));
  let count = 0;
  for (const d of [10, 5, 2, 1]) {
    if (d > maxDenom) continue;
    const take = Math.floor(rem / d);
    count += take;
    rem -= take * d;
  }
  return count;
}

export function isOptimalCoinCombo(coins: readonly number[], target: number, maxDenom = 10): boolean {
  const sum = coins.reduce((acc, v) => acc + v, 0);
  if (sum !== target || coins.length === 0) return false;
  return coins.length <= computeMinCoinCount(target, maxDenom);
}

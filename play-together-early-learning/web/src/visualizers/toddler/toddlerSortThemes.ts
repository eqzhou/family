export type BucketSlot = "a" | "b" | "c";

export interface SortItem {
  icon: string;
  name: string;
  bucket: BucketSlot;
}

export interface SortBucketMeta {
  slot: BucketSlot;
  label: string;
  icon: string;
  bg: string;
}

export interface SortTheme {
  id: string;
  title: string;
  voicePrompt: string;
  buckets: readonly SortBucketMeta[];
  items: readonly SortItem[];
  switchRulePairId?: string;
}

export const SORT_THEMES: readonly SortTheme[] = [
  {
    id: "fruit_vs_animal",
    title: "🍎 水果 vs 🦆 动物",
    voicePrompt: "帮它们找篮子！香甜水果放左边，可爱小动物放右边！",
    switchRulePairId: "warm_vs_cool",
    buckets: [
      { slot: "a", label: "香甜水果", icon: "apple", bg: "bg-[#FFF5EE] border-[#D96B43]" },
      { slot: "b", label: "可爱小动物", icon: "duck", bg: "bg-[#EBF7F0] border-[#388660]" },
    ],
    items: [
      { icon: "strawberry", name: "草莓", bucket: "a" },
      { icon: "rabbit", name: "小兔子", bucket: "b" },
      { icon: "banana", name: "香蕉", bucket: "a" },
      { icon: "cat", name: "小橘猫", bucket: "b" },
      { icon: "apple", name: "红苹果", bucket: "a" },
      { icon: "bear", name: "小熊", bucket: "b" },
    ],
  },
  {
    id: "vehicle_vs_animal",
    title: "🚗 车车 vs 🐾 动物",
    voicePrompt: "会跑的车车放左边，森林小动物放右边！",
    switchRulePairId: "big_vs_small",
    buckets: [
      { slot: "a", label: "有轮子的车", icon: "car", bg: "bg-[#EBF3FA] border-[#2F72B0]" },
      { slot: "b", label: "森林小动物", icon: "dino", bg: "bg-[#EBF7F0] border-[#388660]" },
    ],
    items: [
      { icon: "car", name: "小蓝车", bucket: "a" },
      { icon: "frog", name: "小青蛙", bucket: "b" },
      { icon: "bus", name: "黄巴士", bucket: "a" },
      { icon: "pig", name: "小粉猪", bucket: "b" },
      { icon: "dog", name: "小狗狗", bucket: "b" },
    ],
  },
  {
    id: "warm_vs_cool",
    title: "🔴 暖暖红黄 vs 🔵 蓝绿",
    voicePrompt: "按颜色找家！红黄色放左边，蓝绿色放右边！",
    switchRulePairId: "edible_vs_usable",
    buckets: [
      { slot: "a", label: "红色和黄色", icon: "color_red", bg: "bg-[#FFF8EB] border-[#D89216]" },
      { slot: "b", label: "蓝色和绿色", icon: "color_blue", bg: "bg-[#EBF3FA] border-[#2F72B0]" },
    ],
    items: [
      { icon: "strawberry", name: "红草莓", bucket: "a" },
      { icon: "frog", name: "绿青蛙", bucket: "b" },
      { icon: "duck", name: "小黄鸭", bucket: "a" },
      { icon: "bird", name: "蓝小鸟", bucket: "b" },
      { icon: "banana", name: "黄香蕉", bucket: "a" },
      { icon: "dino", name: "绿恐龙", bucket: "b" },
    ],
  },
  {
    id: "sky_sea_land",
    title: "🌤️ 天空/海里/陆地（3篮）",
    voicePrompt: "三篮大挑战！会飞的放天空，水里游的放海里，地上跑的放陆地！",
    buckets: [
      { slot: "a", label: "天空飞", icon: "bird", bg: "bg-[#EBF3FA] border-[#2F72B0]" },
      { slot: "b", label: "海里游", icon: "fish", bg: "bg-[#E6F7F7] border-[#0E7490]" },
      { slot: "c", label: "陆地跑", icon: "rabbit", bg: "bg-[#EBF7F0] border-[#388660]" },
    ],
    items: [
      { icon: "bird", name: "小蓝鸟", bucket: "a" },
      { icon: "fish", name: "小鱼儿", bucket: "b" },
      { icon: "rabbit", name: "小兔子", bucket: "c" },
      { icon: "kite", name: "小风筝", bucket: "a" },
      { icon: "octopus", name: "小章鱼", bucket: "b" },
      { icon: "bear", name: "小棕熊", bucket: "c" },
    ],
  },
  {
    id: "big_vs_small",
    title: "🐘 大块头 vs 🐜 小不点",
    voicePrompt: "比个头分类！现实里大大的放左边，小小的放右边！",
    switchRulePairId: "vehicle_vs_animal",
    buckets: [
      { slot: "a", label: "大大的", icon: "bus", bg: "bg-[#FEF6E0] border-[#D89216]" },
      { slot: "b", label: "小小的", icon: "strawberry", bg: "bg-[#FFF5EE] border-[#D96B43]" },
    ],
    items: [
      { icon: "bus", name: "大巴士", bucket: "a" },
      { icon: "strawberry", name: "小草莓", bucket: "b" },
      { icon: "dino", name: "大恐龙", bucket: "a" },
      { icon: "egg", name: "小鸡蛋", bucket: "b" },
      { icon: "car", name: "小轿车", bucket: "a" },
    ],
  },
  {
    id: "round_vs_square",
    title: "⚪ 圆溜溜 vs ⬜ 方方正正",
    voicePrompt: "看形状分类！圆圆的放左边，方方的放右边！",
    buckets: [
      { slot: "a", label: "圆溜溜", icon: "apple", bg: "bg-[#FFF5EE] border-[#D96B43]" },
      { slot: "b", label: "方方正正", icon: "box", bg: "bg-[#EBF3FA] border-[#2F72B0]" },
    ],
    items: [
      { icon: "sun", name: "太阳", bucket: "a" },
      { icon: "box", name: "礼物盒", bucket: "b" },
      { icon: "watermelon", name: "西瓜", bucket: "a" },
      { icon: "bus", name: "巴士车身", bucket: "b" },
      { icon: "apple", name: "红苹果", bucket: "a" },
    ],
  },
  {
    id: "edible_vs_usable",
    title: "🍽️ 能吃的 vs 🧰 日用品",
    voicePrompt: "放进嘴里吃掉的放左边，日常用到的东西放右边！",
    switchRulePairId: "fruit_vs_animal",
    buckets: [
      { slot: "a", label: "能吃的", icon: "banana", bg: "bg-[#FFF8EB] border-[#D89216]" },
      { slot: "b", label: "日用品", icon: "cup", bg: "bg-[#F3EEFA] border-[#7C3AED]" },
    ],
    items: [
      { icon: "milk", name: "牛奶", bucket: "a" },
      { icon: "hat", name: "遮阳帽", bucket: "b" },
      { icon: "egg", name: "鸡蛋", bucket: "a" },
      { icon: "umbrella", name: "小雨伞", bucket: "b" },
      { icon: "cup", name: "水杯", bucket: "b" },
    ],
  },
  {
    id: "day_vs_night",
    title: "☀️ 白天活动 vs 🌙 晚安睡前",
    voicePrompt: "白天太阳公公出来时玩放左边，晚上睡前放右边！",
    buckets: [
      { slot: "a", label: "白天活力", icon: "sun", bg: "bg-[#FEF6E0] border-[#D89216]" },
      { slot: "b", label: "夜晚安静", icon: "star", bg: "bg-[#EBF3FA] border-[#204E7A]" },
    ],
    items: [
      { icon: "sun", name: "太阳公公", bucket: "a" },
      { icon: "sleep", name: "盖被睡觉", bucket: "b" },
      { icon: "kite", name: "放风筝", bucket: "a" },
      { icon: "star", name: "小星星", bucket: "b" },
      { icon: "jump", name: "蹦蹦跳跳", bucket: "a" },
    ],
  },
];

export type DrawingStyleKey = "watercolor" | "clay" | "sticker" | "guofeng" | "crayon";
export type DrawingTool = "brush" | "bucket" | "eraser" | "stamp";
export type DrawingBrushTexture = "round" | "crayon" | "watercolor" | "rainbow";

export interface DrawingStyleOption {
  id: DrawingStyleKey;
  label: string;
  emoji: string;
  hint: string;
}

export const DRAWING_STYLES: readonly DrawingStyleOption[] = [
  { id: "watercolor", label: "水彩绘本", emoji: "🎨", hint: "温柔手绘水彩质感" },
  { id: "clay", label: "软萌黏土", emoji: "🧸", hint: "圆润立体超轻黏土风" },
  { id: "sticker", label: "立体贴纸", emoji: "✨", hint: "鼓鼓奶油边贴纸风" },
  { id: "guofeng", label: "国风青绿", emoji: "⛰️", hint: "清雅宣纸山水工笔风" },
  { id: "crayon", label: "蜡笔手账", emoji: "🖍️", hint: "暖萌油画棒肌理风" },
];

export const DRAWING_STYLE_LABEL_MAP: Record<string, string> = {
  watercolor: "水彩绘本",
  clay: "软萌黏土",
  sticker: "立体贴纸",
  guofeng: "国风青绿",
  crayon: "蜡笔手账",
  "hand-drawn": "纯手绘原稿",
};

export const DRAWING_PALETTE = [
  { name: "画笔黑", hex: "#2B241E" },
  { name: "草莓红", hex: "#E04F44" },
  { name: "暖阳橘", hex: "#F27B35" },
  { name: "暖阳黄", hex: "#F2B01E" },
  { name: "柠檬黄", hex: "#FCE15B" },
  { name: "嫩芽绿", hex: "#76C043" },
  { name: "青草绿", hex: "#3E8E68" },
  { name: "薄荷青", hex: "#3AB5A8" },
  { name: "晴空蓝", hex: "#5BC0EB" },
  { name: "天空蓝", hex: "#3578B8" },
  { name: "星空靛", hex: "#4D55A8" },
  { name: "香芋紫", hex: "#7F5DC7" },
  { name: "蜜桃粉", hex: "#E46C9A" },
  { name: "浅樱粉", hex: "#F7B2C4" },
  { name: "树干棕", hex: "#8E5B3A" },
  { name: "纯云白", hex: "#FFFFFF" },
] as const;

export const DRAWING_STAMPS = ["⭐", "🌸", "☁️", "🦋", "❤️", "🌈"] as const;

export interface WordChipOption {
  value: string;
  emoji: string;
  zh: string;
}

export const DRAWING_NUMBER_CHIPS: readonly WordChipOption[] = [
  { value: "one", emoji: "1️⃣", zh: "一只" },
  { value: "two", emoji: "2️⃣", zh: "两只" },
  { value: "three", emoji: "3️⃣", zh: "三只" },
  { value: "four", emoji: "4️⃣", zh: "四只" },
];

export const DRAWING_COLOR_CHIPS: readonly WordChipOption[] = [
  { value: "yellow", emoji: "🟡", zh: "黄色" },
  { value: "red", emoji: "🔴", zh: "红色" },
  { value: "blue", emoji: "🔵", zh: "蓝色" },
  { value: "green", emoji: "🟢", zh: "绿色" },
  { value: "pink", emoji: "🩷", zh: "粉色" },
  { value: "purple", emoji: "🟣", zh: "紫色" },
];

export const DRAWING_NOUN_CHIPS: readonly WordChipOption[] = [
  { value: "duck", emoji: "🦆", zh: "小鸭" },
  { value: "rabbit", emoji: "🐰", zh: "小兔" },
  { value: "cat", emoji: "🐱", zh: "小猫" },
  { value: "bear", emoji: "🐻", zh: "小熊" },
  { value: "dog", emoji: "🐶", zh: "小狗" },
  { value: "frog", emoji: "🐸", zh: "青蛙" },
  { value: "star", emoji: "⭐", zh: "星星" },
];

export const DRAWING_SCENE_CHIPS: readonly WordChipOption[] = [
  { value: "by a sunny pond", emoji: "🪷", zh: "池塘边" },
  { value: "in a flower garden", emoji: "🌷", zh: "花园里" },
  { value: "under a rainbow", emoji: "🌈", zh: "彩虹下" },
  { value: "on a soft cloud", emoji: "☁️", zh: "云朵上" },
];

export interface ColoringTemplateItem {
  id: string;
  label: string;
  emoji: string;
  idea: string;
}

export const DRAWING_TEMPLATES: readonly ColoringTemplateItem[] = [
  { id: "dinosaur", label: "小恐龙", emoji: "🦕", idea: "a friendly green baby dinosaur in a sunny meadow" },
  { id: "rocket", label: "太空火箭", emoji: "🚀", idea: "a bright red rocket flying near smiling stars" },
  { id: "castle", label: "童话城堡", emoji: "🏰", idea: "a magical fairy tale castle on a soft hill" },
  { id: "whale", label: "喷水鲸鱼", emoji: "🐋", idea: "a cheerful blue whale splashing in ocean waves" },
  { id: "butterfly", label: "花间蝴蝶", emoji: "🦋", idea: "a colorful butterfly above blooming flowers" },
  { id: "train", label: "小火车", emoji: "🚂", idea: "a happy little steam train puffing round clouds" },
  { id: "unicorn", label: "独角兽", emoji: "🦄", idea: "a sweet unicorn under a bright rainbow" },
  { id: "garden", label: "向日葵园", emoji: "🌻", idea: "a sunny flower garden with happy tulips and sun" },
  { id: "submarine", label: "潜艇探险", emoji: "🛟", idea: "a yellow submarine exploring underwater bubbles" },
  { id: "panda", label: "圆胖熊猫", emoji: "🐼", idea: "a cute panda munching fresh green bamboo" },
  { id: "rainbow", label: "彩虹云朵", emoji: "🌈", idea: "a bright rainbow over green hills and fluffy clouds" },
  { id: "duck", label: "两只小鸭", emoji: "🦆", idea: "two yellow ducks by a sunny pond" },
  { id: "rabbit", label: "长耳小兔", emoji: "🐰", idea: "one cute pink rabbit in a flower garden" },
  { id: "cake", label: "生日蛋糕", emoji: "🎂", idea: "a joyful birthday cake with glowing candles" },
  { id: "tent", label: "森林帐篷", emoji: "⛺", idea: "a cozy camping tent under trees and stars" },
];

export function resolveArtworkStyleBadge(modelUsed: string): string {
  if (modelUsed === "hand-drawn") return "纯手绘原稿";
  const parts = modelUsed.split(":");
  const key = parts.length > 1 ? parts[parts.length - 1] : "watercolor";
  return DRAWING_STYLE_LABEL_MAP[key] ?? "水彩绘本";
}

export function appendIdeaChip(current: string, chipValue: string): string {
  const trimmed = current.trim();
  if (!trimmed) return "";
  if (trimmed.toLowerCase().includes(chipValue.toLowerCase())) return trimmed;
  return `${trimmed} ${chipValue}`.slice(0, 200);
}

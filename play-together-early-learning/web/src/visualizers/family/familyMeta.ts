import type {
  CompanionRole,
  HabitCategory,
  HabitScheduleRule,
  HabitTimeOfDay,
  MoodTag,
} from "../../types/companion";

export const ROLE_CHOICES: Array<{ id: CompanionRole; label: string; emoji: string }> = [
  { id: "family", label: "全家", emoji: "👨‍👩‍👧‍👦" },
  { id: "mom", label: "妈妈", emoji: "👩" },
  { id: "dad", label: "爸爸", emoji: "👨" },
  { id: "grandparents", label: "祖辈", emoji: "👵" },
];

export const MOOD_CHOICES: Array<{ id: MoodTag; label: string; emoji: string }> = [
  { id: "", label: "无", emoji: "·" },
  { id: "happy", label: "开心", emoji: "😊" },
  { id: "proud", label: "自豪", emoji: "🥳" },
  { id: "calm", label: "安静", emoji: "😌" },
  { id: "giggly", label: "哈哈笑", emoji: "😄" },
  { id: "brave", label: "勇敢", emoji: "💪" },
  { id: "cozy", label: "温馨", emoji: "🥰" },
];

export const CATEGORY_LABELS: Record<HabitCategory, string> = {
  companion: "温馨陪伴",
  reading: "亲子共读",
  outdoor: "户外运动",
  self_care: "生活自理",
  chore: "小帮手",
  sleep: "睡前仪式",
  social: "亲情沟通",
};

export const TIME_OF_DAY_LABELS: Record<HabitTimeOfDay, string> = {
  morning: "晨间",
  after_school: "放学后",
  bedtime: "睡前",
  any: "随时",
};

export const SCHEDULE_RULE_LABELS: Record<HabitScheduleRule, string> = {
  daily: "每天",
  weekdays: "工作日",
  weekends: "周末",
  weekly_3: "每周 3 次",
  weekly_5: "每周 5 次",
};

export const ROLE_BADGE_MAP: Record<CompanionRole, string> = {
  family: "全家",
  mom: "妈妈",
  dad: "爸爸",
  grandparents: "祖辈",
};

export const MOOD_EMOJI_MAP: Record<string, string> = Object.fromEntries(
  MOOD_CHOICES.filter((m) => m.id).map((m) => [m.id, m.emoji]),
);

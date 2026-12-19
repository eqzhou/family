import { addMinutes12h, type ClockLevel, type ClockMinute } from "./clockDialUtils.ts";

export interface TimeSpec {
  hour: number; // 1..12
  minute: ClockMinute;
  storyZh: string;
  isNight?: boolean;
  elapsedMinutes?: number;
  startHour?: number;
  startMinute?: ClockMinute;
}

export const DAILY_STORIES: readonly TimeSpec[] = [
  { hour: 1, minute: 0, storyZh: "午后一点安静听轻音乐", isNight: false },
  { hour: 2, minute: 30, storyZh: "两点半午睡醒来喝水", isNight: false },
  { hour: 3, minute: 15, storyZh: "三点一刻搭建积木城堡", isNight: false },
  { hour: 4, minute: 45, storyZh: "四点四十五收拾玩具回家", isNight: false },
  { hour: 5, minute: 0, storyZh: "傍晚五点在阳台看晚霞", isNight: false },
  { hour: 6, minute: 0, storyZh: "全家人一起吃晚饭", isNight: true },
  { hour: 7, minute: 0, storyZh: "小兔子早上起床刷牙", isNight: false },
  { hour: 8, minute: 0, storyZh: "晚上八点听睡前绘本", isNight: true },
  { hour: 8, minute: 30, storyZh: "背上小书包出发去游乐园", isNight: false },
  { hour: 9, minute: 30, storyZh: "晚安月亮挂上天空", isNight: true },
  { hour: 10, minute: 0, storyZh: "上午吃甜甜的草莓点心", isNight: false },
  { hour: 10, minute: 15, storyZh: "十点一刻画水彩画", isNight: false },
  { hour: 11, minute: 45, storyZh: "十一点四十五洗手准备午饭", isNight: false },
  { hour: 12, minute: 0, storyZh: "香喷喷的午饭时间到", isNight: false },
];

export function formatTimeZh(hour: number, minute: number): string {
  if (minute === 0) return `${hour} 点整`;
  if (minute === 30) return `${hour} 点半`;
  if (minute === 15) return `${hour} 点一刻`;
  return `${hour} 点 ${minute} 分`;
}

export function formatDigital(hour: number, minute: number): string {
  return `${hour}:${String(minute).padStart(2, "0")}`;
}

export function randomTimeChallenge(excludeStory?: string, level: ClockLevel = 2): TimeSpec {
  if (level === 3 && Math.random() < 0.5) {
    const startHour = Math.floor(Math.random() * 12) + 1;
    const startMinute: ClockMinute = Math.random() < 0.5 ? 0 : 30;
    const elapsed = Math.random() < 0.5 ? 60 : 30;
    const end = addMinutes12h(startHour, startMinute, elapsed);
    const stepText = elapsed === 60 ? "1 小时" : "半小时";
    const storyZh = `现在是 ${formatTimeZh(startHour, startMinute)}，再过 ${stepText}是几点？`;
    return {
      hour: end.hour,
      minute: end.minute,
      storyZh,
      isNight: startHour >= 6 && startHour <= 9 ? Math.random() < 0.5 : false,
      elapsedMinutes: elapsed,
      startHour,
      startMinute,
    };
  }

  const allowedMinutes = level === 1 ? [0] : level === 2 ? [0, 30] : [0, 15, 30, 45];
  const filtered = DAILY_STORIES.filter(
    (item) => allowedMinutes.includes(item.minute) && item.storyZh !== excludeStory,
  );
  const pool = filtered.length > 0 ? filtered : DAILY_STORIES.filter((item) => item.storyZh !== excludeStory);
  return pool[Math.floor(Math.random() * pool.length)] ?? DAILY_STORIES[0];
}

export function buildClockReadChoices(
  target: TimeSpec,
): Array<{ hour: number; minute: ClockMinute }> {
  const altMinute: ClockMinute =
    target.minute === 0 ? 30 : target.minute === 30 ? 0 : target.minute === 15 ? 45 : 15;
  const nextHour = target.hour === 12 ? 1 : target.hour + 1;
  return (
    [
      { hour: target.hour, minute: target.minute },
      { hour: target.hour, minute: altMinute },
      { hour: nextHour, minute: target.minute },
    ] as Array<{ hour: number; minute: ClockMinute }>
  ).sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
}

import type { IllustratedStorybook } from "../types/api";

export type StorybookSpeechMode = "bilingual" | "zh" | "en";
export type StorybookSpeechSpeed = "relaxed" | "standard";
export type CuratedNarrationVoice = "marin" | "coral" | "sage" | "fable";

export const CURATED_NARRATION_VOICES: ReadonlyArray<{
  id: CuratedNarrationVoice;
  label: string;
}> = [
  { id: "marin", label: "温柔姐姐 (Marin)" },
  { id: "coral", label: "暖心妈妈 (Coral)" },
  { id: "sage", label: "清澈老师 (Sage)" },
  { id: "fable", label: "绘本叔叔 (Fable)" },
];

export const SPEECH_MODE_LABELS: Record<StorybookSpeechMode, string> = {
  bilingual: "双语伴读",
  zh: "仅中文",
  en: "仅英文",
};

export const SPEECH_SPEED_LABELS: Record<StorybookSpeechSpeed, string> = {
  relaxed: "舒缓语速",
  standard: "标准语速",
};

export const MAX_REPAINT_INSTRUCTION_LENGTH = 300;

export const DEFAULT_PARTIAL_REASON =
  "部分页面尚未画完，可点击「一键补画全部缺页」继续完成";

const SPEECH_MODE_ORDER: StorybookSpeechMode[] = ["bilingual", "zh", "en"];

export function nextSpeechMode(mode: StorybookSpeechMode): StorybookSpeechMode {
  const idx = SPEECH_MODE_ORDER.indexOf(mode);
  return SPEECH_MODE_ORDER[(idx + 1) % SPEECH_MODE_ORDER.length];
}

export function nextSpeechSpeed(speed: StorybookSpeechSpeed): StorybookSpeechSpeed {
  return speed === "relaxed" ? "standard" : "relaxed";
}

export function speechSpeedValue(speed: StorybookSpeechSpeed): number {
  return speed === "relaxed" ? 0.8 : 1;
}

export function sanitizeRepaintInstruction(raw: string): string {
  return raw.trim().slice(0, MAX_REPAINT_INSTRUCTION_LENGTH);
}

export function countMissingPages(book: IllustratedStorybook | null): number {
  if (!book) return 0;
  return book.pages.filter((page) => !page.image_url).length;
}

export function describePartialReason(book: IllustratedStorybook | null): string {
  if (!book || book.status !== "partial") return "";
  const reason = book.partial_reason?.trim();
  return reason || DEFAULT_PARTIAL_REASON;
}

export interface ReadAloudSegment {
  text: string;
  lang: "zh-CN" | "en-US";
  style: string;
}

/** Ordered utterances for one page according to the chosen speech mode. */
export function buildReadAloudPlan(
  englishText: string,
  chineseCaption: string,
  mode: StorybookSpeechMode,
): ReadAloudSegment[] {
  const english: ReadAloudSegment = { text: englishText, lang: "en-US", style: "story_en" };
  const chinese: ReadAloudSegment = { text: chineseCaption, lang: "zh-CN", style: "story_zh" };
  if (mode === "en") return englishText.trim() ? [english] : [];
  if (mode === "zh") return chineseCaption.trim() ? [chinese] : [];
  const plan: ReadAloudSegment[] = [];
  if (englishText.trim()) plan.push(english);
  if (chineseCaption.trim()) plan.push(chinese);
  return plan;
}

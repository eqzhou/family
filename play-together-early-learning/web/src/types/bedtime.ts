import type { IllustratedStorybook } from "./api";

export type BedtimeMood = "calm" | "cozy" | "dreamy" | "lullaby";
export type BedtimeLanguageMode = "zh" | "bilingual" | "en";
export type ParentVoicePlayMode = "before" | "after" | "both" | "off";

export interface BedtimeSeries {
  id: string;
  title_zh: string;
  title_en: string;
  protagonist_zh: string;
  protagonist_en: string;
  setting_zh: string;
  setting_en: string;
  icon_key: string;
  accent_hex: string;
  mood: BedtimeMood;
  tagline_zh: string;
  lullaby_cue_zh: string;
}

export interface BedtimeSootheTheme {
  id: string;
  label_zh: string;
  emoji: string;
  prompt_hint_zh: string;
  guidance_zh: string;
}

export interface CreateBedtimeTaleReq {
  series_id: string;
  child_day_memory?: string;
  mood?: BedtimeMood;
  language_mode?: BedtimeLanguageMode;
  soothe_theme?: string;
  freeform_idea?: string;
  generate_cover?: boolean;
}

export interface UpdateBedtimePreferencesReq {
  parent_voice_media_id?: string | null;
  play_parent_voice_mode?: ParentVoicePlayMode;
}

export interface BedtimePlaylistItem {
  book: IllustratedStorybook;
  page_count: number;
  estimated_seconds: number;
  series_badge_zh: string;
  wind_down_intro_zh: string;
  goodnight_outro_zh: string;
}

export interface BedtimePlaylistResponse {
  child_id: string;
  child_name: string;
  night_greeting_zh: string;
  recommended_sleep_minutes: number;
  ambient_lullaby_hint_zh: string;
  series_catalog: BedtimeSeries[];
  soothe_themes?: BedtimeSootheTheme[];
  parent_voice_media_id?: string;
  parent_voice_url?: string;
  play_parent_voice_mode?: ParentVoicePlayMode;
  items: BedtimePlaylistItem[];
}

import type { IllustratedStorybook } from "./api";

export type BedtimeMood = "calm" | "cozy" | "dreamy" | "lullaby";
export type BedtimeLanguageMode = "zh" | "bilingual" | "en";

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

export interface CreateBedtimeTaleReq {
  series_id: string;
  child_day_memory?: string;
  mood?: BedtimeMood;
  language_mode?: BedtimeLanguageMode;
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
  items: BedtimePlaylistItem[];
}

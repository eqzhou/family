import type { VocabCardDTO } from "./learning";
import type { ChildStarSummary } from "./progress";

export type PrintableSubject = "both" | "math" | "english" | "tracing" | "spatial";

export type PrintablePrintKind =
  | "ten_frame"
  | "bond"
  | "number_line"
  | "balance"
  | "compare_lr"
  | "coins"
  | "pattern"
  | "fair_share"
  | "count";

export type PrintableVisualPayload = Record<string, unknown>;

export interface PrintableMathItem {
  prompt_zh: string;
  equation_display: string;
  icon_key: string;
  count_a: number;
  count_b: number;
  skill_id?: string;
  print_kind?: PrintablePrintKind;
  visual_payload?: PrintableVisualPayload;
}

export interface PrintableEnglishMatchRight {
  code: string;
  word_id: string;
  word: string;
  phonics_sound: string;
}

export interface PrintableEnglishPairAnswer {
  left_index: number;
  right_code: string;
  word_id: string;
  word: string;
}

export interface PrintableEnglishMatchDTO {
  left_items: VocabCardDTO[];
  right_items: PrintableEnglishMatchRight[];
  answer_pairs: PrintableEnglishPairAnswer[];
}

export interface PrintableTracingItem {
  kind: "number" | "letter";
  glyph: string;
  secondary_glyph: string;
  stroke_hint: string;
  vocab_word: string;
  icon_key: string;
}

export interface PrintableSpatialItem {
  kind: "cvc_initial" | "clock_draw" | "mirror_grid";
  prompt_zh: string;
  payload: Record<string, unknown>;
}

export interface PrintableAnswerItem {
  index: number;
  section: "math" | "english" | "spatial";
  label: string;
  answer: string;
  hint_zh: string;
}

export interface PrintableWorksheetDTO {
  child_name: string;
  age_years: number;
  generated_date: string;
  math_stage: string;
  english_stage: string;
  seed: number;
  subject: PrintableSubject;
  difficulty?: number;
  weak_only?: boolean;
  theme_icon_key?: string;
  theme_label_zh?: string;
  skill_ids?: string[];
  math_items: PrintableMathItem[];
  english_items: VocabCardDTO[];
  english_match_pairs?: PrintableEnglishMatchDTO | null;
  tracing_items?: PrintableTracingItem[];
  spatial_items?: PrintableSpatialItem[];
  answer_key: PrintableAnswerItem[];
  offline_game_tip_zh: string;
}

export interface CompletePrintableReq {
  seed: number;
  worksheetDate?: string;
  skillIds?: string[];
}

export interface CompletePrintableRes {
  awarded: boolean;
  duplicate: boolean;
  capped: boolean;
  stars_earned: number;
  worksheet_date: string;
  seed: number;
  practiced_skills: string[];
  summary: ChildStarSummary | null;
}

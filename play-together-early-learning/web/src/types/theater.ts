export type TheaterStageTheme =
  | "meadow"
  | "pond"
  | "sunset"
  | "magic"
  | "ocean"
  | "night"
  | "picnic"
  | "road";

export type TheaterCategory = "生活日常" | "动物派对" | "奇幻冒险" | "睡前晚安";
export type HostEmotion = "happy" | "excited" | "surprised" | "proud" | "cozy";

export interface RoleplayQuickReply {
  id: string;
  label_en: string;
  icon_key: string;
  color_hex: string;
  prop_icon?: string;
}

export interface TheaterAct {
  act_number: number;
  act_title_zh: string;
  stage_cue_zh: string;
  prompt_en: string;
  parent_hint_zh: string;
  quick_replies: RoleplayQuickReply[];
  co_star_cue_en?: string;
}

export interface RoleplayScenario {
  id: string;
  title_zh: string;
  title_en: string;
  category_tag: TheaterCategory;
  difficulty_stars: number;
  stage_theme: TheaterStageTheme;
  host_name_zh: string;
  host_name_en: string;
  host_icon: string;
  host_voice: string;
  co_star_name_zh?: string;
  co_star_icon?: string;
  co_star_voice?: string;
  tts_style?: string;
  setting_bg: string;
  opening_line_en: string;
  parent_hint_zh: string;
  quick_replies: RoleplayQuickReply[];
  acts: TheaterAct[];
  finale_badge_zh: string;
  finale_line_en: string;
}

export interface RoleplayTurnResponse {
  reply_en: string;
  recast_sentence_en: string;
  praise_zh: string;
  next_prompt_en: string;
  host_emotion?: HostEmotion;
  stage_prop_icon?: string;
  stage_action_zh?: string;
  co_star_line_en?: string;
  next_act_number?: number;
  act_completed?: boolean;
  show_completed?: boolean;
}

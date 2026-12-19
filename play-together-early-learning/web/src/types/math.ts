import type { MathStageCode } from "./auth";

export interface MathVisualSpec {
  kind:
    | "ten_frame"
    | "number_bond"
    | "compare_groups"
    | "pattern_train"
    | "balance_scale"
    | "flash_dots"
    | "number_line"
    | "plate_split"
    | "compare_diff"
    | "mini_shop";
  icon_key: string;
  secondary_icon_key: string;
  frame_cells: number;
  primary_count: number;
  secondary_count: number;
  interactive_make_ten: boolean;
  whole: number;
  part_a: number;
  part_b: number;
  missing_slot: "whole" | "part_b";
  left_count: number;
  right_count: number;
  compare_target: "more" | "less";
  compare_question_kind?: "more" | "fewer" | "add_to_equal" | "move_to_equal";
  compare_flip_rows?: boolean;
  sequence_icons: string[];
  choice_options: string[];
  pattern_blank_index?: number;
  left_total: number;
  right_known: number;
  substitute_ratio?: number;
  substitute_left_count?: number;
  break_ten_cross_out?: number;
  share_groups?: number;
  flash_ms?: number;
  flash_layout?: "dice" | "split_groups" | "scattered" | "ten_frame" | "fingers" | "rekenrek";
  flash_group_a?: number;
  flash_group_b?: number;
  line_max?: number;
  line_start?: number;
  line_delta?: number;
  line_delta_2?: number;
  line_target?: number;
  line_mode?: "hop" | "estimate";
  line_question_kind?: "target" | "missing_delta" | "two_step";
  shop_item_name_zh?: string;
  shop_price?: number;
  shop_paid?: number;
  shop_second_item_name_zh?: string;
  shop_second_price?: number;
  shop_second_icon_key?: string;
  shop_budget?: number;
  shop_mode?: "pay_exact" | "make_change" | "cart_two" | "budget_pick";
}

export interface MathProblem {
  problem_id: string;
  stage: MathStageCode;
  skill_id: string;
  skill_title_zh: string;
  prompt_zh: string;
  equation_display: string;
  input_mode: "keypad" | "choice";
  choices: string[];
  expected_answer: string;
  socratic_hints?: string[];
  visual_spec: MathVisualSpec;
  recommended_difficulty?: number | null;
}

export interface BuggyStep {
  step_index: number;
  text_zh: string;
  math_expr: string;
}

export interface BuggyRobotProblem {
  problem_id: string;
  skill_id: string;
  robot_name: string;
  intro_voice_zh: string;
  question_expr: string;
  steps: BuggyStep[];
  buggy_step_index: number;
  robot_wrong_answer: string;
  true_answer: string;
  explain_fix_zh: string;
  visual_kind?: string;
  visual_data?: Record<string, unknown>;
  fix_choices?: string[];
}

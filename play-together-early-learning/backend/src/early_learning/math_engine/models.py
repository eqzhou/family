"""Strongly typed models for deterministic math visuals, problems, and grading."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class MathVisualSpec(BaseModel):
    """Exact visual instructions rendered via deterministic components on the frontend."""

    kind: Literal[
        "ten_frame",
        "number_bond",
        "compare_groups",
        "pattern_train",
        "balance_scale",
        "flash_dots",
        "number_line",
        "plate_split",
        "compare_diff",
        "mini_shop",
    ]
    icon_key: str = "strawberry"
    secondary_icon_key: str = "star"
    # Ten-frame / Place-value fields
    frame_cells: int = 10
    primary_count: int = 0
    secondary_count: int = 0
    interactive_make_ten: bool = False
    # Number-bond & Plate-split fields
    whole: int = 0
    part_a: int = 0
    part_b: int = 0
    missing_slot: Literal["whole", "part_b"] = "whole"
    # Compare-groups & Compare-diff fields
    left_count: int = 0
    right_count: int = 0
    compare_target: Literal["more", "less"] = "more"
    compare_question_kind: Literal["more", "fewer", "add_to_equal", "move_to_equal"] = "more"
    compare_flip_rows: bool = False
    # Pattern-train fields
    sequence_icons: list[str] = Field(default_factory=list)
    choice_options: list[str] = Field(default_factory=list)
    pattern_blank_index: int = -1
    # Balance-scale & equivalence substitution fields
    left_total: int = 0
    right_known: int = 0
    substitute_ratio: int = 0
    substitute_left_count: int = 0
    # Break-ten & fair-share helper fields
    break_ten_cross_out: int = 0
    share_groups: int = 2
    # Flash subitizing fields
    flash_ms: int = 1800
    flash_layout: Literal[
        "dice", "split_groups", "scattered", "ten_frame", "fingers", "rekenrek"
    ] = "split_groups"
    flash_group_a: int = 0
    flash_group_b: int = 0
    # Number-line fields
    line_max: int = 10
    line_start: int = 0
    line_delta: int = 0
    line_delta_2: int = 0
    line_target: int = 0
    line_mode: Literal["hop", "estimate"] = "hop"
    line_question_kind: Literal["target", "missing_delta", "two_step"] = "target"
    # Mini-shop coin fields
    shop_item_name_zh: str = ""
    shop_price: int = 0
    shop_paid: int = 0
    shop_second_item_name_zh: str = ""
    shop_second_price: int = 0
    shop_second_icon_key: str = ""
    shop_budget: int = 0
    shop_mode: Literal["pay_exact", "make_change", "cart_two", "budget_pick"] = "pay_exact"


class MathProblem(BaseModel):
    """Deterministic math problem with Socratic scaffolds and spoiler tokens."""

    problem_id: str
    stage: Literal["M0", "M1", "M2", "M3"]
    skill_id: str
    skill_title_zh: str
    prompt_zh: str
    equation_display: str
    input_mode: Literal["keypad", "choice"] = "keypad"
    choices: list[str] = Field(default_factory=list)
    expected_answer: str
    forbidden_spoiler_tokens: list[str]
    socratic_hints: list[str]
    visual_spec: MathVisualSpec
    recommended_difficulty: int | None = None


class BuggyStep(BaseModel):
    """Single step shown on Clumsy Robot Bobo's whiteboard."""

    step_index: int
    text_zh: str
    math_expr: str


class BuggyRobotProblem(BaseModel):
    """AI-literacy math challenge: spot where Clumsy Robot Bobo made a reasoning error."""

    problem_id: str
    skill_id: str
    robot_name: str = "迷糊机器人波波 🤖"
    intro_voice_zh: str
    question_expr: str
    steps: list[BuggyStep]
    buggy_step_index: int
    robot_wrong_answer: str
    true_answer: str
    explain_fix_zh: str
    visual_kind: str = ""
    visual_data: dict[str, object] = Field(default_factory=dict)
    fix_choices: list[str] = Field(default_factory=list)


class GradeOutcome(BaseModel):
    """Deterministic grading result with misconception diagnosis."""

    correct: bool
    normalized_answer: str
    expected_answer: str
    misconception_tag: str
    default_hint_zh: str

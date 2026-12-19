"""Structured A4 printable worksheet builder with non-spoiler visual specs."""

from __future__ import annotations

import hashlib
import random

from early_learning.agents.tutor_agents import PlannerAgent
from early_learning.curriculum.catalog import VOCAB_BY_ID
from early_learning.curriculum.interests import resolve_interest_icons, resolve_worksheet_theme
from early_learning.english_engine.vocabulary import VocabCardDTO, select_i_plus_one_words
from early_learning.math_engine.generator import build_problem
from early_learning.math_engine.models import MathProblem
from early_learning.orchestrator.models import (
    PrintableAnswerItem,
    PrintableEnglishMatchDTO,
    PrintableEnglishMatchRight,
    PrintableEnglishPairAnswer,
    PrintableMathItem,
    PrintablePrintKind,
    PrintableSubject,
    PrintableWorksheetDTO,
)
from early_learning.orchestrator.printable_templates import (
    build_spatial_items,
    build_tracing_items,
)
from early_learning.orchestrator.stage_progress import select_weak_printable_targets
from qinzi_hub.domain.spaced_repetition import prioritized_english_review_ids
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.time_utils import app_today

_RIGHT_CODES = ("A", "B", "C", "D", "E", "F", "G", "H")


def _to_printable_math_item(prob: MathProblem) -> PrintableMathItem:
    """Map deterministic MathProblem specs into true paper-ready SVG specs without spoilers."""
    spec = prob.visual_spec
    sid = prob.skill_id
    prompt = prob.prompt_zh
    eq = prob.equation_display
    cnt_a = spec.primary_count or spec.part_a or spec.left_count or spec.left_total or 3
    cnt_b = spec.secondary_count or spec.right_count or spec.right_known or 0
    print_kind: PrintablePrintKind = "count"
    payload: dict[str, object] = {}

    if sid in ("bonds_5", "bonds_10", "plate_split") or (
        spec.kind == "number_bond" and sid != "break_ten_sub"
    ):
        print_kind = "bond"
        eq = f"{spec.part_a} + [  ] = {spec.whole}" if sid != "add_sub_10" else eq
        cnt_a, cnt_b = spec.whole, spec.part_a
        payload = {
            "whole": spec.whole,
            "part_a": spec.part_a,
            "part_b_blank": True,
            "icon_key": spec.icon_key,
        }
    elif sid == "number_line_hop" or spec.kind == "number_line":
        print_kind = "number_line"
        cnt_a, cnt_b = max(1, spec.line_start), abs(spec.line_delta)
        payload = {
            "line_max": spec.line_max,
            "start_tick": spec.line_start,
            "delta": abs(spec.line_delta),
            "direction": "right" if spec.line_delta >= 0 else "left",
            "question_kind": spec.line_question_kind,
            "target_tick": spec.line_target,
            "delta_2": spec.line_delta_2,
        }
    elif sid == "mini_shop_coins" or spec.kind == "mini_shop":
        print_kind = "coins"
        coins_mode = spec.shop_mode
        coin_options = (
            [1, 1, 1, 1, 1, 5, 10] if spec.shop_price <= 10 else [1, 1, 1, 1, 1, 5, 5, 10]
        )
        if coins_mode == "make_change":
            prompt = f"小商店：{spec.shop_item_name_zh} 标价 {spec.shop_price} 元，付 {spec.shop_paid} 元，应找回几元？"
            eq = f"付 {spec.shop_paid} 元，找回 [  ] 元"
            cnt_a, cnt_b = spec.shop_paid, spec.shop_price
        elif coins_mode == "cart_two":
            prompt = (
                f"小商店：买 {spec.shop_item_name_zh}（{spec.shop_paid} 元）和"
                f" {spec.shop_second_item_name_zh}（{spec.shop_second_price} 元），请在下方圈出合计应付的硬币！"
            )
            eq = "买 2 样：圈硬币凑正好"
            cnt_a, cnt_b = spec.shop_paid, spec.shop_second_price
        else:
            prompt = f"小商店：想买 {spec.shop_item_name_zh}（标价 {spec.shop_price} 元），请在下方圈出正好应付的硬币！"
            eq = f"买 {spec.shop_item_name_zh}：圈硬币凑正好"
            cnt_a, cnt_b = spec.shop_price, 0
        payload = {
            "item_name": spec.shop_item_name_zh, "price": spec.shop_price,
            "coins_mode": coins_mode, "paid_amount": spec.shop_paid,
            "second_item_name": spec.shop_second_item_name_zh,
            "second_price": spec.shop_second_price,
            "second_icon_key": spec.secondary_icon_key or spec.icon_key,
            "coin_options": coin_options, "icon_key": spec.icon_key,
        }
    elif sid in ("balance_logic", "balance_substitute") or spec.kind == "balance_scale":
        print_kind = "balance"
        is_sub = spec.substitute_ratio > 0 and spec.substitute_left_count > 0
        cnt_a, cnt_b = (spec.substitute_left_count, spec.substitute_ratio) if is_sub else (spec.left_total, spec.right_known)
        payload = {
            "left_total": 0 if is_sub else spec.left_total, "right_known": spec.right_known,
            "icon_key": spec.icon_key, "secondary_icon_key": spec.secondary_icon_key or "star",
            "substitute_ratio": spec.substitute_ratio, "substitute_left_count": spec.substitute_left_count,
        }
    elif sid in ("compare_amount", "compare_diff") or spec.kind in ("compare_groups", "compare_diff"):
        print_kind = "compare_lr"
        cnt_a, cnt_b = spec.left_count, spec.right_count
        payload = {
            "left_count": spec.left_count, "right_count": spec.right_count,
            "left_icon": spec.icon_key, "right_icon": spec.secondary_icon_key or "star",
            "target": spec.compare_target, "flip_rows": spec.compare_flip_rows,
            "question_kind": spec.compare_question_kind,
        }
    elif sid in ("fair_share", "fair_share_groups"):
        print_kind = "fair_share"
        total = spec.primary_count + spec.secondary_count
        cnt_a, cnt_b = total, 0
        payload = {"total_count": total, "groups": spec.share_groups or 2, "icon_key": spec.icon_key}
    elif sid == "pattern_ab" or spec.kind == "pattern_train":
        print_kind = "pattern"
        cnt_a, cnt_b = len(spec.sequence_icons), 0
        payload = {
            "sequence_icons": list(spec.sequence_icons),
            "blank_index": len(spec.sequence_icons)
            if spec.pattern_blank_index < 0
            else spec.pattern_blank_index,
            "choice_options": list(spec.choice_options),
        }
    elif sid == "break_ten_sub":
        print_kind = "ten_frame"
        cross_out = spec.break_ten_cross_out or spec.part_a
        whole_cnt = spec.whole or (spec.primary_count + spec.secondary_count)
        cnt_a, cnt_b = whole_cnt, cross_out
        payload = {
            "frame_cells": 20,
            "primary_count": whole_cnt,
            "secondary_count": 0,
            "cross_out_count": cross_out,
            "icon_key": spec.icon_key,
        }
    elif spec.kind == "ten_frame" or sid in ("place_value_20", "make_ten_add"):
        print_kind = "ten_frame"
        payload = {
            "frame_cells": spec.frame_cells or (20 if spec.primary_count + spec.secondary_count > 10 else 10),
            "primary_count": spec.primary_count,
            "secondary_count": spec.secondary_count,
            "cross_out_count": spec.break_ten_cross_out,
            "icon_key": spec.icon_key,
            "secondary_icon_key": spec.secondary_icon_key,
            "make_ten": spec.interactive_make_ten,
        }
    else:
        print_kind = "count"
        payload = {"count": cnt_a, "icon_key": spec.icon_key}

    return PrintableMathItem(
        prompt_zh=prompt,
        equation_display=eq,
        icon_key=spec.icon_key,
        count_a=cnt_a,
        count_b=cnt_b,
        skill_id=sid,
        print_kind=print_kind,
        visual_payload=payload,
    )


def _build_english_match_pairs(
    words: list[VocabCardDTO], *, seed: int
) -> PrintableEnglishMatchDTO | None:
    if not words:
        return None
    rng = random.Random(seed + 911)
    shuffled = list(words)
    if len(shuffled) > 1:
        # Ensure right column is genuinely shuffled rather than identical to left order.
        for _ in range(5):
            rng.shuffle(shuffled)
            if [w.id for w in shuffled] != [w.id for w in words]:
                break
    right_items = [
        PrintableEnglishMatchRight(
            code=_RIGHT_CODES[i] if i < len(_RIGHT_CODES) else str(i + 1),
            word_id=w.id,
            word=w.word,
            phonics_sound=w.phonics_sound,
        )
        for i, w in enumerate(shuffled)
    ]
    code_by_id = {r.word_id: r.code for r in right_items}
    answer_pairs = [
        PrintableEnglishPairAnswer(
            left_index=idx + 1,
            right_code=code_by_id[w.id],
            word_id=w.id,
            word=w.word,
        )
        for idx, w in enumerate(words)
    ]
    return PrintableEnglishMatchDTO(
        left_items=words,
        right_items=right_items,
        answer_pairs=answer_pairs,
    )


def create_printable_worksheet(
    repo: LearnerRepository,
    planner: PlannerAgent,
    user_id: str,
    child_id: str,
    *,
    seed: int | None = None,
    subject: PrintableSubject = "both",
    difficulty: int = 1,
    weak_only: bool = False,
) -> PrintableWorksheetDTO:
    """Assemble structured A4 math, English matching, tracing, or spatial practice sheets."""
    child = repo.get_child(user_id, child_id)
    mastery = repo.list_mastery(user_id, child_id)
    safe_diff = 2 if difficulty >= 2 else 1
    today = app_today()
    day_seed = today.toordinal() if seed is None else seed
    child_seed = day_seed + int.from_bytes(hashlib.sha256(child_id.encode()).digest()[:4])
    pref_icons = resolve_interest_icons(child.interests)
    theme_icon_key, theme_label_zh = resolve_worksheet_theme(child.interests)

    math_count = 4 if subject == "both" else 6 if subject == "math" else 0
    english_count = 4 if subject == "both" else 6 if subject == "english" else 0

    weak_math_ids, weak_word_ids = (
        select_weak_printable_targets(mastery, math_limit=math_count, english_limit=english_count)
        if weak_only
        else ([], [])
    )
    has_weak_targets = bool(weak_math_ids or weak_word_ids)

    skills = (
        weak_math_ids
        if (weak_only and math_count and weak_math_ids)
        else (planner.select_today_math_skills(child.math_stage, mastery, count=math_count) if math_count else [])
    )
    math_items: list[PrintableMathItem] = []
    answers: list[PrintableAnswerItem] = []
    used_skill_ids: list[str] = []

    for idx, sid in enumerate(skills):
        prob = build_problem(
            sid, difficulty=safe_diff, seed=child_seed + idx * 17, preferred_icons=pref_icons
        )
        item = _to_printable_math_item(prob)
        math_items.append(item)
        used_skill_ids.append(prob.skill_id)
        answers.append(
            PrintableAnswerItem(
                index=idx + 1,
                section="math",
                label=item.equation_display or prob.prompt_zh,
                answer=prob.expected_answer,
                hint_zh=prob.socratic_hints[0] if prob.socratic_hints else "数一数，再想一想",
            )
        )

    known = {m.skill_id for m in mastery if m.domain == "english" and m.level >= 1}
    due_words = prioritized_english_review_ids(mastery, allowed_vocab_ids=VOCAB_BY_ID, as_of=today)
    if weak_only and english_count and weak_word_ids:
        words = [
            VocabCardDTO(
                id=w.id, word=w.word, category=w.category, icon_key=w.icon_key,
                color_hex=w.color_hex, phonics_sound=w.phonics_sound,
                cvc_letters=list(w.cvc_letters) if w.cvc_letters else [],
                badge_emoji=w.badge_emoji, visual_hint_zh=w.visual_hint_zh,
            )
            for wid in weak_word_ids
            if (w := VOCAB_BY_ID.get(wid)) is not None
        ]
    else:
        words = (
            select_i_plus_one_words(
                known, stage=child.english_stage, count=english_count,
                seed=child_seed, due_word_ids=due_words,
            ).target_words
            if english_count
            else []
        )
    match_pairs = _build_english_match_pairs(words, seed=child_seed)
    code_by_id = {p.word_id: p.right_code for p in (match_pairs.answer_pairs if match_pairs else [])}
    for idx, w in enumerate(words):
        used_skill_ids.append(w.id)
        hint_code = f" · 连线 {idx + 1}→{code_by_id[w.id]}" if w.id in code_by_id else ""
        answers.append(
            PrintableAnswerItem(
                index=idx + 1,
                section="english",
                label=f"{w.word}{hint_code}",
                answer=VOCAB_BY_ID[w.id].parent_note_zh,
                hint_zh=w.phonics_sound,
            )
        )

    tracing_items = build_tracing_items() if subject == "tracing" else []
    spatial_items: list = []
    if subject == "spatial":
        spatial_items, spatial_answers = build_spatial_items(difficulty=safe_diff, seed=child_seed)
        answers.extend(spatial_answers)

    tip_map = {
        "tracing": "✍️ 描红小提示：握好粗三角彩笔，先沿虚线慢写一遍，再跟着箭头发音念出数字或字母哦！",
        "spatial": "🧭 空间与拼读玩法：CVC 填首音先慢慢拼读，画时钟记得短针看小时、长针看分钟，对称画可以拿小镜子照一照验证！",
    }
    return PrintableWorksheetDTO(
        child_name=child.display_name,
        age_years=child.age_years,
        generated_date=today.isoformat(),
        math_stage=child.math_stage,
        english_stage=child.english_stage,
        math_items=math_items,
        english_items=words,
        english_match_pairs=match_pairs,
        tracing_items=tracing_items,
        spatial_items=spatial_items,
        seed=day_seed,
        subject=subject,
        difficulty=safe_diff,
        weak_only=weak_only,
        theme_icon_key=theme_icon_key,
        theme_label_zh=theme_label_zh,
        skill_ids=list(dict.fromkeys(used_skill_ids)),
        answer_key=answers,
        offline_game_tip_zh=(
            (
                "🎯 薄弱项专项巩固纸：本页优先抽选待复习或易错题，放慢节奏用实物摆一摆就通透啦！"
                if has_weak_targets
                else "🌟 目前没有明显薄弱项，已为你排版一套轻松的综合巩固练习！"
            )
            if weak_only
            else tip_map.get(
                subject,
                "💡 纸面亲子玩法：先让孩子用手指点着图案大声数数、涂上喜欢的颜色，"
                "英语连线由爸妈读单词、孩子把左图和右词连起来，不考中文默写！",
            )
        ),
    )

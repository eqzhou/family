"""Unit tests for pure spaced-repetition scheduling and weekly growth summaries."""

from __future__ import annotations

from datetime import date, timedelta

from qinzi_hub.domain.models import ChildProfile, MasteryRecord, ParentReport, SessionStats
from qinzi_hub.domain.spaced_repetition import (
    build_review_queue,
    compute_next_review_date,
    interval_days_for_mastery,
    parse_practiced_date,
    prioritized_english_review_ids,
    prioritized_math_review_ids,
)
from qinzi_hub.domain.weekly_summary import build_weekly_growth_summary


def test_spaced_repetition_intervals_and_timezone_date_parsing() -> None:
    today = date(2026, 12, 11)
    assert parse_practiced_date("2026-12-10T23:30:00+08:00") == date(2026, 12, 10)
    # 2026-12-10T18:00:00Z is 2026-12-11 02:00 in Asia/Shanghai
    assert parse_practiced_date("2026-12-10T18:00:00Z") == date(2026, 12, 11)
    assert parse_practiced_date("bad-date") is None

    rec_l0 = MasteryRecord(
        child_id="c1", domain="math", skill_id="count_1_5", level=0, total_attempts=1,
        last_practiced="2026-12-10T10:00:00+08:00",
    )
    rec_l1 = MasteryRecord(
        child_id="c1", domain="math", skill_id="bonds_5", level=1, total_attempts=3,
        last_practiced="2026-12-08T10:00:00+08:00",
    )
    rec_l2 = MasteryRecord(
        child_id="c1", domain="math", skill_id="bonds_10", level=2, total_attempts=6,
        last_practiced="2026-12-08T10:00:00+08:00",
    )
    rec_l3 = MasteryRecord(
        child_id="c1", domain="english", skill_id="apple", level=3, total_attempts=9,
        last_practiced="2026-11-25T10:00:00+08:00",
    )
    rec_struggled = MasteryRecord(
        child_id="c1", domain="math", skill_id="add_sub_10", level=1, wrong_streak=2,
        needs_review=True, total_attempts=4, last_practiced="2026-12-11T09:00:00+08:00",
    )

    assert interval_days_for_mastery(rec_l0) == 1
    assert interval_days_for_mastery(rec_l1) == 3
    assert interval_days_for_mastery(rec_l2) == 7
    assert interval_days_for_mastery(rec_l3) == 14
    assert interval_days_for_mastery(rec_struggled) == 0

    assert compute_next_review_date(rec_l0, as_of=today) == date(2026, 12, 11)
    assert compute_next_review_date(rec_l1, as_of=today) == date(2026, 12, 11)
    assert compute_next_review_date(rec_l2, as_of=today) == date(2026, 12, 15)  # not due yet
    assert compute_next_review_date(rec_l3, as_of=today) == date(2026, 12, 9)   # 2d overdue
    assert compute_next_review_date(rec_struggled, as_of=today) == today


def test_review_queue_orders_struggled_then_overdue_then_due_today() -> None:
    today = date(2026, 12, 11)
    mastery = [
        MasteryRecord(
            child_id="c1", domain="math", skill_id="bonds_5", level=1, total_attempts=3,
            last_practiced="2026-12-08T10:00:00+08:00",  # due today (3d)
        ),
        MasteryRecord(
            child_id="c1", domain="math", skill_id="count_1_5", level=1, total_attempts=3,
            last_practiced="2026-12-01T10:00:00+08:00",  # overdue 7d
        ),
        MasteryRecord(
            child_id="c1", domain="math", skill_id="add_sub_10", level=0, wrong_streak=2,
            needs_review=True, total_attempts=2, last_practiced="2026-12-11T10:00:00+08:00",
        ),
        MasteryRecord(
            child_id="c1", domain="math", skill_id="bonds_10", level=2, total_attempts=6,
            last_practiced="2026-12-10T10:00:00+08:00",  # future (not due)
        ),
        MasteryRecord(
            child_id="c1", domain="english", skill_id="apple", level=1, total_attempts=3,
            last_practiced="2026-12-05T10:00:00+08:00",  # overdue 3d
        ),
        MasteryRecord(
            child_id="c1", domain="english", skill_id="cat", level=2, total_attempts=6,
            last_practiced="2026-12-10T10:00:00+08:00",  # future
        ),
    ]
    supported_math = {"count_1_5", "bonds_5", "bonds_10", "add_sub_10"}
    titles = {"count_1_5": "点数", "bonds_5": "5的分合", "bonds_10": "凑10", "add_sub_10": "10以内加减"}
    vocab = {"apple": "apple", "cat": "cat"}

    queue = build_review_queue(
        "c1",
        mastery,
        math_skill_titles=titles,
        supported_math_skills=supported_math,
        vocab_words=vocab,
        as_of=today,
    )
    assert queue.due_total == 4
    assert queue.math_due_count == 3
    assert queue.english_due_count == 1
    assert [i.skill_id for i in queue.math_due] == ["add_sub_10", "count_1_5", "bonds_5"]
    assert [i.due_reason for i in queue.math_due] == ["struggled", "overdue", "due_today"]
    assert [i.skill_id for i in queue.english_due] == ["apple"]
    assert queue.recommended_track == "math"

    assert prioritized_math_review_ids(
        mastery, supported_math_skills=supported_math, as_of=today
    ) == ["add_sub_10", "count_1_5", "bonds_5"]
    assert prioritized_english_review_ids(
        mastery, allowed_vocab_ids=vocab, as_of=today
    ) == ["apple"]


def test_weekly_growth_summary_aggregates_wow_deltas_and_cold_start() -> None:
    today = date(2026, 12, 11)
    child = ChildProfile(
        id="c1", display_name="姐姐", age_years=6, avatar_emoji="🌟",
        mode="explorer", math_stage="M1", english_stage="E1",
    )
    sessions = [
        SessionStats(child_id="c1", session_date=today - timedelta(days=10), elapsed_seconds=300, completed_missions=1),
        SessionStats(child_id="c1", session_date=today - timedelta(days=2), elapsed_seconds=420, completed_missions=2),
        SessionStats(child_id="c1", session_date=today, elapsed_seconds=300, completed_missions=1),
    ]
    mastery = [
        MasteryRecord(
            child_id="c1", domain="math", skill_id="bonds_10", level=2, total_attempts=5,
            last_practiced="2026-12-10T10:00:00+08:00",
        ),
        MasteryRecord(
            child_id="c1", domain="english", skill_id="apple", level=1, total_attempts=3,
            last_practiced="2026-12-06T10:00:00+08:00",
        ),
    ]
    reports = [
        ParentReport(
            child_id="c1", report_date=today.isoformat(), summary_headline="很棒",
            strengths=["专注"], focus_points=[], dinner_table_prompts=["晚饭数一数苹果！"],
        )
    ]
    titles = {"bonds_10": "凑 10 好朋友分合"}
    vocab = {"apple": "apple"}
    queue = build_review_queue(
        "c1", mastery, math_skill_titles=titles, supported_math_skills={"bonds_10"},
        vocab_words=vocab, as_of=today,
    )
    summary = build_weekly_growth_summary(
        child=child, sessions_14d=sessions, mastery=mastery, reports=reports,
        review_queue=queue, math_skill_titles=titles, vocab_words=vocab, as_of=today,
    )
    assert summary.week_start == "2026-12-05"
    assert summary.week_end == "2026-12-11"
    assert summary.active_days == 2
    assert summary.total_elapsed_seconds == 720
    assert summary.total_completed_missions == 3
    assert summary.prev_week_elapsed_seconds == 300
    assert summary.elapsed_delta_seconds == 420
    assert summary.mastered_math_count == 1
    assert summary.mastered_english_words == 1
    assert summary.due_review_count == 1
    assert "凑 10 好朋友分合" in summary.practiced_this_week_skills
    assert summary.dinner_table_prompt_zh == "晚饭数一数苹果！"
    assert "姐姐本周成长周报" in summary.share_text_zh
    assert "比上周多投入" in summary.highlights_zh[0]

    # Cold start week produces friendly non-empty highlights & focus tips
    empty_queue = build_review_queue(
        "c1", [], math_skill_titles=titles, supported_math_skills={"bonds_10"},
        vocab_words=vocab, as_of=today,
    )
    cold = build_weekly_growth_summary(
        child=child, sessions_14d=[], mastery=[], reports=[],
        review_queue=empty_queue, math_skill_titles=titles, vocab_words=vocab, as_of=today,
    )
    assert cold.active_days == 0
    assert cold.highlights_zh and cold.next_week_focus_zh and cold.share_text_zh

"""Tenant-isolated store for sibling co-play rounds and shared family wishes."""

from __future__ import annotations

import sqlite3
import uuid
from contextlib import AbstractContextManager
from pathlib import Path

from qinzi_hub.domain.coplay import (
    CoPlayAnswerResult,
    CoPlayKind,
    FamilySharedWish,
    FamilyWishesBundle,
    SiblingContribution,
    allocate_shared_cost,
)
from qinzi_hub.domain.stars import (
    ALLOWED_WISH_ICONS,
    ChildStarSummary,
    StarEvent,
    build_star_summary,
)
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.sqlite_conn import enable_sqlite_wal, open_sqlite_connection
from qinzi_hub.repository.star_wishes_store import row_to_wish
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.time_utils import app_now, app_today


def _load_child_star_summary(
    conn: sqlite3.Connection, user_id: str, child_id: str, today_str: str
) -> ChildStarSummary:
    agg = conn.execute(
        """SELECT
               COALESCE(SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END), 0) AS total_earned,
               COALESCE(SUM(CASE WHEN delta < 0 THEN -delta ELSE 0 END), 0) AS total_spent,
               COALESCE(SUM(CASE WHEN delta > 0 AND source != 'starter_backfill'
                                      AND event_date = ? THEN delta ELSE 0 END), 0) AS today_earned
           FROM star_events WHERE user_id = ? AND child_id = ?""",
        (today_str, user_id, child_id),
    ).fetchone()
    wish_rows = conn.execute(
        """SELECT * FROM star_wishes WHERE user_id = ? AND child_id = ? AND is_active = 1
           ORDER BY cost_stars ASC, created_at ASC""",
        (user_id, child_id),
    ).fetchall()
    event_rows = conn.execute(
        """SELECT * FROM star_events WHERE user_id = ? AND child_id = ?
           ORDER BY created_at DESC, rowid DESC LIMIT 8""",
        (user_id, child_id),
    ).fetchall()
    events = [
        StarEvent(
            id=str(r["id"]), child_id=str(r["child_id"]), delta=int(r["delta"]),
            source=str(r["source"]), source_key=r["source_key"], reason_zh=str(r["reason_zh"]),
            event_date=str(r["event_date"]), created_at=str(r["created_at"]),
        )
        for r in event_rows
    ]
    return build_star_summary(
        child_id=child_id,
        total_earned=int(agg["total_earned"]) if agg else 0,
        total_spent=int(agg["total_spent"]) if agg else 0,
        today_earned=int(agg["today_earned"]) if agg else 0,
        wishes=[row_to_wish(r) for r in wish_rows],
        recent_events=events,
    )


class CoPlayStore:
    """SQLite persistence for server-verified sibling co-play rounds and shared family wishes."""

    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        enable_sqlite_wal(self._db_path)
        with self._connect() as conn:
            initialize_database(conn)

    def _connect(self) -> AbstractContextManager[sqlite3.Connection]:
        return open_sqlite_connection(self._db_path)

    @staticmethod
    def _require_child(conn: sqlite3.Connection, user_id: str, child_id: str) -> None:
        if not conn.execute(
            "SELECT 1 FROM children WHERE user_id = ? AND id = ?", (user_id, child_id)
        ).fetchone():
            raise KeyError("未找到孩子档案")

    @staticmethod
    def _ensure_default_shared_wish(conn: sqlite3.Connection, user_id: str) -> None:
        exists = conn.execute(
            "SELECT 1 FROM family_shared_wishes WHERE user_id = ? LIMIT 1", (user_id,)
        ).fetchone()
        if exists is not None:
            return
        now_iso = app_now().isoformat(timespec="seconds")
        conn.execute(
            """INSERT INTO family_shared_wishes
               (id, user_id, title_zh, icon_key, target_stars, redeemed_count, is_active, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, 0, 1, ?, ?)""",
            (f"fwish_{uuid.uuid4().hex[:12]}", user_id, "全家周末野餐小探险", "frog", 40, now_iso, now_iso),
        )

    @staticmethod
    def _row_to_wish(row: sqlite3.Row, total_avail: int) -> FamilySharedWish:
        target = int(row["target_stars"])
        return FamilySharedWish(
            id=str(row["id"]), title_zh=str(row["title_zh"]), icon_key=str(row["icon_key"]),
            target_stars=target, redeemed_count=int(row["redeemed_count"]),
            is_active=bool(row["is_active"]), ready_to_redeem=total_avail >= target,
            created_at=str(row["created_at"]), updated_at=str(row["updated_at"]),
        )

    def create_round(
        self, user_id: str, *, teacher_id: str, learner_id: str, kind: CoPlayKind, correct_choice_id: str
    ) -> str:
        if teacher_id == learner_id:
            raise ValueError("小老师和小达人需要选择两位不同的宝贝哦")
        round_id = f"cp_{uuid.uuid4().hex[:12]}"
        today_str = app_today().isoformat()
        now_iso = app_now().isoformat(timespec="seconds")
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._require_child(conn, user_id, teacher_id)
            self._require_child(conn, user_id, learner_id)
            conn.execute(
                """INSERT INTO coplay_rounds
                   (id, user_id, teacher_id, learner_id, kind, correct_choice_id, round_date, completed, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)""",
                (round_id, user_id, teacher_id, learner_id, kind, correct_choice_id, today_str, now_iso),
            )
        return round_id

    def answer_round(
        self, user_id: str, *, round_id: str, choice_id: str, stars_store: StarsRepository
    ) -> CoPlayAnswerResult:
        today_str = app_today().isoformat()
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                "SELECT * FROM coplay_rounds WHERE id = ? AND user_id = ?", (round_id, user_id)
            ).fetchone()
            if row is None:
                raise KeyError("未找到这轮共玩题目")
            teacher_id, learner_id = str(row["teacher_id"]), str(row["learner_id"])
            if teacher_id == learner_id:
                raise ValueError("小老师和小达人不能是同一位宝贝")
            self._require_child(conn, user_id, teacher_id)
            self._require_child(conn, user_id, learner_id)

            if int(row["completed"]) == 1:
                return CoPlayAnswerResult(
                    round_id=round_id, correct=True, duplicate=True,
                    teacher_id=teacher_id, learner_id=learner_id,
                    teacher_summary=_load_child_star_summary(conn, user_id, teacher_id, today_str),
                    learner_summary=_load_child_star_summary(conn, user_id, learner_id, today_str),
                )
            if choice_id.strip() != str(row["correct_choice_id"]):
                return CoPlayAnswerResult(
                    round_id=round_id, correct=False, duplicate=False,
                    teacher_id=teacher_id, learner_id=learner_id,
                    teacher_summary=_load_child_star_summary(conn, user_id, teacher_id, today_str),
                    learner_summary=_load_child_star_summary(conn, user_id, learner_id, today_str),
                )
            cur = conn.execute(
                "UPDATE coplay_rounds SET completed = 1 WHERE id = ? AND user_id = ? AND completed = 0",
                (round_id, user_id),
            )
            if cur.rowcount != 1:
                return CoPlayAnswerResult(
                    round_id=round_id, correct=True, duplicate=True,
                    teacher_id=teacher_id, learner_id=learner_id,
                    teacher_summary=_load_child_star_summary(conn, user_id, teacher_id, today_str),
                    learner_summary=_load_child_star_summary(conn, user_id, learner_id, today_str),
                )
            t_award = stars_store.award_stars_in_conn(
                conn, user_id, teacher_id, delta=1, source="sibling_coplay",
                source_key=f"coplay:{round_id}:teacher",
                reason_zh="小老师考考你·暖心搭档奖励", apply_daily_cap=True,
            )
            l_award = stars_store.award_stars_in_conn(
                conn, user_id, learner_id, delta=1, source="sibling_coplay",
                source_key=f"coplay:{round_id}:learner",
                reason_zh="小老师考考你·勇敢作答奖励", apply_daily_cap=True,
            )
            return CoPlayAnswerResult(
                round_id=round_id, correct=True, duplicate=False,
                teacher_id=teacher_id, learner_id=learner_id,
                teacher_delta=t_award.delta_applied, learner_delta=l_award.delta_applied,
                teacher_capped=t_award.capped, learner_capped=l_award.capped,
                teacher_summary=t_award.summary, learner_summary=l_award.summary,
            )

    def _build_wishes_bundle_in_conn(self, conn: sqlite3.Connection, user_id: str) -> FamilyWishesBundle:
        self._ensure_default_shared_wish(conn, user_id)
        today_str = app_today().isoformat()
        child_rows = conn.execute(
            "SELECT id, display_name, avatar_emoji FROM children WHERE user_id = ? ORDER BY created_at ASC, id ASC",
            (user_id,),
        ).fetchall()
        contributions: list[SiblingContribution] = []
        total_avail = 0
        total_earned = 0
        for ch in child_rows:
            cid = str(ch["id"])
            agg = conn.execute(
                """SELECT
                       COALESCE(SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END), 0) AS earned,
                       COALESCE(SUM(CASE WHEN delta < 0 THEN -delta ELSE 0 END), 0) AS spent,
                       COALESCE(SUM(CASE WHEN delta > 0 AND source != 'starter_backfill'
                                              AND event_date = ? THEN delta ELSE 0 END), 0) AS today_e
                   FROM star_events WHERE user_id = ? AND child_id = ?""",
                (today_str, user_id, cid),
            ).fetchone()
            earned = int(agg["earned"]) if agg else 0
            spent = int(agg["spent"]) if agg else 0
            avail = max(0, earned - spent)
            total_avail += avail
            total_earned += earned
            contributions.append(
                SiblingContribution(
                    child_id=cid, display_name=str(ch["display_name"]),
                    avatar_emoji=str(ch["avatar_emoji"] or "🌟"),
                    available_stars=avail, total_earned=earned,
                    today_earned=int(agg["today_e"]) if agg else 0,
                )
            )
        wish_rows = conn.execute(
            """SELECT * FROM family_shared_wishes WHERE user_id = ? AND is_active = 1
               ORDER BY target_stars ASC, created_at ASC""",
            (user_id,),
        ).fetchall()
        return FamilyWishesBundle(
            wishes=[self._row_to_wish(r, total_avail) for r in wish_rows],
            total_available_stars=total_avail, total_earned_stars=total_earned,
            children_contributions=contributions,
        )

    def get_family_wishes(self, user_id: str) -> FamilyWishesBundle:
        with self._connect() as conn:
            has_any = conn.execute(
                "SELECT 1 FROM family_shared_wishes WHERE user_id = ? LIMIT 1", (user_id,)
            ).fetchone()
            if has_any is not None:
                return self._build_wishes_bundle_in_conn(conn, user_id)
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            return self._build_wishes_bundle_in_conn(conn, user_id)

    def create_family_wish(
        self, user_id: str, *, title_zh: str, target_stars: int, icon_key: str = "frog"
    ) -> FamilySharedWish:
        clean_title = title_zh.strip()[:60]
        if not clean_title:
            raise ValueError("心愿标题不能为空")
        clean_icon = icon_key if icon_key in ALLOWED_WISH_ICONS else "frog"
        safe_target = max(1, min(int(target_stars), 1000))
        now_iso = app_now().isoformat(timespec="seconds")
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._ensure_default_shared_wish(conn, user_id)
            active_cnt = int(
                conn.execute(
                    "SELECT COUNT(*) FROM family_shared_wishes WHERE user_id = ? AND is_active = 1",
                    (user_id,),
                ).fetchone()[0]
            )
            if active_cnt >= 8:
                raise ValueError("最多同时设置 8 个全家大心愿")
            row = conn.execute(
                """INSERT INTO family_shared_wishes
                   (id, user_id, title_zh, icon_key, target_stars, redeemed_count, is_active, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, 0, 1, ?, ?) RETURNING *""",
                (f"fwish_{uuid.uuid4().hex[:12]}", user_id, clean_title, clean_icon, safe_target, now_iso, now_iso),
            ).fetchone()
            bundle = self._build_wishes_bundle_in_conn(conn, user_id)
            return self._row_to_wish(row, bundle.total_available_stars)

    def delete_family_wish(self, user_id: str, wish_id: str) -> bool:
        now_iso = app_now().isoformat(timespec="seconds")
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            cur = conn.execute(
                """UPDATE family_shared_wishes SET is_active = 0, updated_at = ?
                   WHERE user_id = ? AND id = ? AND is_active = 1""",
                (now_iso, user_id, wish_id),
            )
            if cur.rowcount == 0:
                raise KeyError("未找到该全家大心愿")
            return True

    def redeem_family_wish(
        self, user_id: str, wish_id: str
    ) -> tuple[FamilySharedWish, FamilyWishesBundle, dict[str, int]]:
        today_str = app_today().isoformat()
        now_iso = app_now().isoformat(timespec="seconds")
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            wish_row = conn.execute(
                "SELECT * FROM family_shared_wishes WHERE user_id = ? AND id = ? AND is_active = 1",
                (user_id, wish_id),
            ).fetchone()
            if wish_row is None:
                raise KeyError("未找到该全家大心愿")
            target, title_zh = int(wish_row["target_stars"]), str(wish_row["title_zh"])
            bundle = self._build_wishes_bundle_in_conn(conn, user_id)
            balances = {c.child_id: c.available_stars for c in bundle.children_contributions}
            deductions = allocate_shared_cost(balances, target)
            for cid, amt in deductions.items():
                conn.execute(
                    """INSERT INTO star_events
                       (id, user_id, child_id, delta, source, source_key, reason_zh, event_date, created_at)
                       VALUES (?, ?, ?, ?, 'wish_redeem', NULL, ?, ?, ?)""",
                    (f"star_{uuid.uuid4().hex[:12]}", user_id, cid, -amt, f"全家合力兑现：{title_zh}", today_str, now_iso),
                )
            updated_row = conn.execute(
                """UPDATE family_shared_wishes SET redeemed_count = redeemed_count + 1, updated_at = ?
                   WHERE user_id = ? AND id = ? RETURNING *""",
                (now_iso, user_id, wish_id),
            ).fetchone()
            next_bundle = self._build_wishes_bundle_in_conn(conn, user_id)
            return self._row_to_wish(updated_row, next_bundle.total_available_stars), next_bundle, deductions

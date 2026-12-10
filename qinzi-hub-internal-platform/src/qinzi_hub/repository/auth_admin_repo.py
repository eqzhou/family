"""Cohesive user self-service, active session management, and admin governance store."""

from __future__ import annotations

import sqlite3
from collections.abc import Callable
from contextlib import AbstractContextManager

from qinzi_hub.domain.auth import AuthSession, User
from qinzi_hub.safety.password import validate_display_name
from qinzi_hub.safety.session_auth import format_utc_iso, is_session_expired, utc_now

ConnectionFactory = Callable[[], AbstractContextManager[sqlite3.Connection]]


class AuthAdminStore:
    """Focused SQLite operations composed by AuthRepository for self-service and admin flows."""

    def __init__(self, connect: ConnectionFactory) -> None:
        self._connect = connect

    def update_display_name(self, user_id: str, display_name: str) -> User:
        """Update a user's validated display_name and return the refreshed User."""
        cleaned = validate_display_name(display_name)
        now = format_utc_iso(utc_now())
        with self._connect() as conn:
            row = conn.execute(
                "UPDATE users SET display_name = ?, updated_at = ? WHERE id = ? RETURNING *",
                (cleaned, now, user_id),
            ).fetchone()
            if row is None:
                raise KeyError("未找到用户")
            return User(**dict(row))

    def update_password(
        self,
        user_id: str,
        password_hash: str,
        *,
        keep_session_id: str | None = None,
    ) -> int:
        """Atomically update password_hash and revoke all sessions except keep_session_id."""
        cleaned_hash = password_hash.strip()
        if not cleaned_hash:
            raise ValueError("密码哈希不能为空")
        now = format_utc_iso(utc_now())
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            updated = conn.execute(
                "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
                (cleaned_hash, now, user_id),
            ).rowcount
            if updated == 0:
                raise KeyError("未找到用户")
            if keep_session_id:
                revoked = conn.execute(
                    """UPDATE auth_sessions SET revoked_at = ?
                    WHERE user_id = ? AND revoked_at IS NULL AND id != ?""",
                    (now, user_id, keep_session_id),
                ).rowcount
            else:
                revoked = conn.execute(
                    """UPDATE auth_sessions SET revoked_at = ?
                    WHERE user_id = ? AND revoked_at IS NULL""",
                    (now, user_id),
                ).rowcount
            return int(revoked)

    def list_user_sessions(self, user_id: str) -> list[AuthSession]:
        """Return active (non-revoked, non-expired) sessions ordered by last_seen_at DESC."""
        now = utc_now()
        with self._connect() as conn:
            rows = conn.execute(
                """SELECT * FROM auth_sessions
                WHERE user_id = ? AND revoked_at IS NULL
                ORDER BY last_seen_at DESC, created_at DESC, rowid DESC""",
                (user_id,),
            ).fetchall()
        sessions: list[AuthSession] = []
        for row in rows:
            if not is_session_expired(row["expires_at"], now=now):
                sessions.append(AuthSession(**dict(row)))
        return sessions

    def revoke_session_by_id(self, user_id: str, session_id: str) -> bool:
        """Revoke one session strictly scoped to user_id to prevent cross-user IDOR."""
        now = format_utc_iso(utc_now())
        with self._connect() as conn:
            return bool(
                conn.execute(
                    """UPDATE auth_sessions SET revoked_at = ?
                    WHERE user_id = ? AND id = ? AND revoked_at IS NULL""",
                    (now, user_id, session_id),
                ).rowcount
            )

    def revoke_other_sessions(self, user_id: str, *, keep_session_id: str) -> int:
        """Revoke all active sessions of user_id except keep_session_id."""
        now = format_utc_iso(utc_now())
        with self._connect() as conn:
            return int(
                conn.execute(
                    """UPDATE auth_sessions SET revoked_at = ?
                    WHERE user_id = ? AND id != ? AND revoked_at IS NULL""",
                    (now, user_id, keep_session_id),
                ).rowcount
            )

    def touch_session_seen(self, session_id: str, *, last_seen_at: str) -> None:
        """Update last_seen_at for an active session."""
        with self._connect() as conn:
            conn.execute(
                "UPDATE auth_sessions SET last_seen_at = ? WHERE id = ? AND revoked_at IS NULL",
                (last_seen_at, session_id),
            )

    def list_users(self) -> list[User]:
        """List all registered users ordered by created_at ASC."""
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM users ORDER BY created_at ASC, rowid ASC").fetchall()
            return [User(**dict(row)) for row in rows]

    def set_user_active(self, user_id: str, *, is_active: bool) -> User:
        """Enable or disable a user; disabling atomically revokes all active sessions."""
        now = format_utc_iso(utc_now())
        active_flag = 1 if is_active else 0
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                "UPDATE users SET is_active = ?, updated_at = ? WHERE id = ? RETURNING *",
                (active_flag, now, user_id),
            ).fetchone()
            if row is None:
                raise KeyError("未找到用户")
            if not is_active:
                conn.execute(
                    "UPDATE auth_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
                    (now, user_id),
                )
            return User(**dict(row))

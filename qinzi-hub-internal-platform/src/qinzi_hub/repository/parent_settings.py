"""Tenant-isolated Parent PIN & Parent Console lock settings repository."""

from __future__ import annotations

import hmac
import re
import sqlite3
from contextlib import AbstractContextManager
from pathlib import Path

from pydantic import BaseModel
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.sqlite_conn import enable_sqlite_wal, open_sqlite_connection
from qinzi_hub.safety.session_auth import format_utc_iso, utc_now

_PIN_PATTERN = re.compile(r"^[0-9]{4,8}$")
_KEY_PARENT_PIN = "parent_pin"
_KEY_CONSOLE_LOCK = "parent_console_pin_required"


class ParentPinStatus(BaseModel):
    """Publicly safe status of a household's Parent PIN and console entry lock."""

    is_custom_pin: bool = False
    console_lock_enabled: bool = False


class InvalidParentPinError(ValueError):
    """Raised when a supplied Parent PIN fails verification."""


def validate_parent_pin(raw_pin: str) -> str:
    """Ensure a Parent PIN consists strictly of 4 to 8 ASCII digits."""
    cleaned = raw_pin.strip()
    if not _PIN_PATTERN.fullmatch(cleaned):
        raise ValueError("家长 PIN 码需为 4–8 位纯数字")
    return cleaned


class ParentSettingsRepository:
    """Manage per-tenant parent PIN and console gate flags in `user_settings`."""

    def __init__(self, db_path: Path, default_pin: str = "1234") -> None:
        self._db_path = db_path
        self._default_pin = default_pin.strip() or "1234"
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        enable_sqlite_wal(self._db_path)
        with self._connect() as conn:
            initialize_database(conn, default_pin=self._default_pin)

    def _connect(self) -> AbstractContextManager[sqlite3.Connection]:
        return open_sqlite_connection(self._db_path)

    def _read_map(self, conn: sqlite3.Connection, user_id: str) -> dict[str, str]:
        rows = conn.execute(
            "SELECT key, value FROM user_settings WHERE user_id = ? AND key IN (?, ?)",
            (user_id, _KEY_PARENT_PIN, _KEY_CONSOLE_LOCK),
        ).fetchall()
        return {str(r["key"]): str(r["value"]) for r in rows}

    def get_status(self, user_id: str) -> ParentPinStatus:
        with self._connect() as conn:
            settings = self._read_map(conn, user_id)
        saved_pin = settings.get(_KEY_PARENT_PIN)
        is_custom = saved_pin is not None and not hmac.compare_digest(
            saved_pin.encode(), self._default_pin.encode()
        )
        lock_enabled = settings.get(_KEY_CONSOLE_LOCK) == "1"
        return ParentPinStatus(
            is_custom_pin=is_custom,
            console_lock_enabled=lock_enabled,
        )

    def verify_pin(self, user_id: str, pin: str) -> bool:
        candidate = pin.strip()
        if not candidate:
            return False
        with self._connect() as conn:
            settings = self._read_map(conn, user_id)
        expected = settings.get(_KEY_PARENT_PIN, self._default_pin)
        if not expected:
            return False
        return hmac.compare_digest(candidate.encode(), expected.encode())

    def update_pin(
        self,
        user_id: str,
        *,
        new_pin: str,
        current_pin: str = "",
        password_verified: bool = False,
    ) -> ParentPinStatus:
        validated_new = validate_parent_pin(new_pin)
        now_iso = format_utc_iso(utc_now())
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            settings = self._read_map(conn, user_id)
            saved_pin = settings.get(_KEY_PARENT_PIN)
            is_custom = saved_pin is not None and not hmac.compare_digest(
                saved_pin.encode(), self._default_pin.encode()
            )
            if is_custom and not password_verified:
                expected = saved_pin or self._default_pin
                if not current_pin.strip() or not hmac.compare_digest(
                    current_pin.strip().encode(), expected.encode()
                ):
                    raise InvalidParentPinError("当前家长 PIN 不正确（忘记 PIN 可勾选使用登录密码重置）")
            conn.execute(
                """
                INSERT INTO user_settings (user_id, key, value, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(user_id, key) DO UPDATE SET
                    value = excluded.value,
                    updated_at = excluded.updated_at
                """,
                (user_id, _KEY_PARENT_PIN, validated_new, now_iso),
            )
        return self.get_status(user_id)

    def set_console_lock(self, user_id: str, *, enabled: bool, pin: str) -> ParentPinStatus:
        if not self.verify_pin(user_id, pin):
            raise InvalidParentPinError("家长 PIN 不正确，无法更改家长台门禁")
        now_iso = format_utc_iso(utc_now())
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                """
                INSERT INTO user_settings (user_id, key, value, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(user_id, key) DO UPDATE SET
                    value = excluded.value,
                    updated_at = excluded.updated_at
                """,
                (user_id, _KEY_CONSOLE_LOCK, "1" if enabled else "0", now_iso),
            )
        return self.get_status(user_id)

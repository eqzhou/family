"""Atomic account registration, legacy ownership, sessions and administrator invites."""

from __future__ import annotations

import hmac
import re
import secrets
import sqlite3
from contextlib import AbstractContextManager
from pathlib import Path

from qinzi_hub.domain.auth import (
    AuthSession,
    InviteCode,
    Principal,
    User,
    generate_invite_id,
    generate_session_id,
    generate_user_id,
)
from qinzi_hub.repository.auth_admin_repo import AuthAdminStore
from qinzi_hub.repository.schema import TENANT_TABLES, initialize_database
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.safety.password import normalize_username
from qinzi_hub.safety.session_auth import format_utc_iso, is_session_expired, utc_now


class AuthRepository:
    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path
        db_path.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as conn:
            initialize_database(conn)
        self._admin = AuthAdminStore(self._connect)

    def _connect(self) -> AbstractContextManager[sqlite3.Connection]:
        return open_sqlite_connection(self._db_path)

    def count_users(self) -> int:
        with self._connect() as conn:
            return conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]

    def get_legacy_owner_user_id(self) -> str | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT value FROM settings WHERE key = 'legacy_owner_user_id'"
            ).fetchone()
            return row[0] if row else None

    def get_user_by_id(self, user_id: str) -> User | None:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            return User(**dict(row)) if row else None

    def get_user_by_username(self, username: str) -> User | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM users WHERE username = ?", (normalize_username(username),)
            ).fetchone()
            return User(**dict(row)) if row else None

    def register_user(
        self,
        *,
        username: str,
        display_name: str,
        password_hash: str,
        invite_code: str | None = None,
        env_invite_code: str = "",
        allow_local_bootstrap: bool = True,
    ) -> User:
        now = format_utc_iso(utc_now())
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            first = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0
            username = normalize_username(username)
            if conn.execute("SELECT 1 FROM users WHERE username = ?", (username,)).fetchone():
                raise FileExistsError("用户名已存在")
            if first and not env_invite_code and not allow_local_bootstrap:
                raise PermissionError("请先在 .env 配置 REGISTRATION_INVITE_CODE，或于本机访问完成初始化")
            if env_invite_code or not first:
                self._consume_invite(conn, invite_code or "", env_invite_code)
            user = User(
                id=generate_user_id(),
                username=username,
                display_name=display_name,
                password_hash=password_hash,
                role="admin" if first else "member",
                created_at=now,
                updated_at=now,
            )
            conn.execute(
                """INSERT INTO users
                (id, username, display_name, password_hash, role, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (user.id, username, display_name, password_hash, user.role, now, now),
            )
            if first:
                for table in (*TENANT_TABLES, "user_settings"):
                    conn.execute(
                        f"UPDATE {table} SET user_id = ? WHERE user_id = 'legacy_owner'", (user.id,)
                    )
                conn.execute(
                    "INSERT OR IGNORE INTO settings (key, value) VALUES ('legacy_owner_user_id', ?)",
                    (user.id,),
                )
            return user

    @staticmethod
    def _consume_invite(conn: sqlite3.Connection, code: str, env_code: str) -> None:
        code = code.strip().upper()
        if (
            code
            and env_code
            and hmac.compare_digest(code.encode(), env_code.strip().upper().encode())
        ):
            return
        row = conn.execute("SELECT * FROM invite_codes WHERE code = ?", (code,)).fetchone()
        if not row or not InviteCode(**dict(row)).is_usable():
            raise PermissionError("邀请码无效、已过期或已用完")
        conn.execute(
            "UPDATE invite_codes SET used_count = used_count + 1 WHERE id = ?", (row["id"],)
        )

    def create_session(
        self,
        *,
        user_id: str,
        token_hash: str,
        expires_at: str,
        user_agent: str = "",
        ip_address: str = "",
    ) -> AuthSession:
        now = format_utc_iso(utc_now())
        session = AuthSession(
            id=generate_session_id(),
            user_id=user_id,
            token_hash=token_hash,
            created_at=now,
            expires_at=expires_at,
            last_seen_at=now,
            user_agent=user_agent,
            ip_address=ip_address,
        )
        with self._connect() as conn:
            conn.execute(
                """INSERT INTO auth_sessions
                (id,user_id,token_hash,created_at,expires_at,last_seen_at,user_agent,ip_address)
                VALUES (?,?,?,?,?,?,?,?)""",
                tuple(session.model_dump(exclude={"revoked_at"}).values()),
            )
        return session

    def resolve_session(self, token_hash: str) -> tuple[Principal, AuthSession] | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM auth_sessions WHERE token_hash = ? AND revoked_at IS NULL",
                (token_hash,),
            ).fetchone()
            if not row or is_session_expired(row["expires_at"]):
                return None
            session = AuthSession(**dict(row))
            row = conn.execute(
                "SELECT * FROM users WHERE id = ? AND is_active = 1", (session.user_id,)
            ).fetchone()
            if not row:
                return None
            legacy = conn.execute(
                "SELECT value FROM settings WHERE key = 'legacy_owner_user_id'"
            ).fetchone()
            user = User(**dict(row))
            return user.to_principal(
                session_id=session.id, is_legacy_owner=bool(legacy and legacy[0] == user.id)
            ), session

    def renew_session(self, session_id: str, *, new_expires_at: str, last_seen_at: str) -> None:
        with self._connect() as conn:
            conn.execute(
                "UPDATE auth_sessions SET expires_at = ?, last_seen_at = ? WHERE id = ? AND revoked_at IS NULL",
                (new_expires_at, last_seen_at, session_id),
            )

    def revoke_session_by_token_hash(self, token_hash: str) -> bool:
        with self._connect() as conn:
            return bool(
                conn.execute(
                    "UPDATE auth_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL",
                    (format_utc_iso(utc_now()), token_hash),
                ).rowcount
            )

    def revoke_user_sessions(self, user_id: str) -> int:
        with self._connect() as conn:
            return conn.execute(
                "UPDATE auth_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
                (format_utc_iso(utc_now()), user_id),
            ).rowcount

    def update_last_login(self, user_id: str, *, logged_in_at: str) -> None:
        with self._connect() as conn:
            conn.execute(
                "UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?",
                (logged_in_at, logged_in_at, user_id),
            )

    def list_invites(self) -> list[InviteCode]:
        with self._connect() as conn:
            return [
                InviteCode(**dict(row))
                for row in conn.execute(
                    "SELECT * FROM invite_codes ORDER BY created_at DESC, rowid DESC"
                )
            ]

    def create_invite(
        self,
        *,
        created_by: str,
        code: str | None = None,
        note: str = "",
        max_uses: int = 1,
        expires_at: str | None = None,
    ) -> InviteCode:
        code = (code or f"FAM-{secrets.token_hex(4)}").strip().upper()
        if (
            not re.fullmatch(r"[A-Z0-9_-]{4,32}", code)
            or not 1 <= max_uses <= 100
            or len(note) > 100
        ):
            raise ValueError("邀请码参数不合法")
        invite = InviteCode(
            id=generate_invite_id(),
            code=code,
            note=note,
            created_by=created_by,
            max_uses=max_uses,
            expires_at=expires_at,
            created_at=format_utc_iso(utc_now()),
        )
        with self._connect() as conn:
            admin = conn.execute(
                "SELECT 1 FROM users WHERE id = ? AND role = 'admin' AND is_active = 1",
                (created_by,),
            ).fetchone()
            if not admin:
                raise PermissionError("仅管理员可创建邀请码")
            try:
                conn.execute(
                    """INSERT INTO invite_codes
                    (id,code,note,created_by,max_uses,expires_at,created_at) VALUES (?,?,?,?,?,?,?)""",
                    (invite.id, code, note, created_by, max_uses, expires_at, invite.created_at),
                )
            except sqlite3.IntegrityError as exc:
                raise FileExistsError("邀请码已存在") from exc
        return invite

    def revoke_invite(self, invite_id: str) -> bool:
        with self._connect() as conn:
            return bool(
                conn.execute(
                    "UPDATE invite_codes SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?",
                    (format_utc_iso(utc_now()), invite_id),
                ).rowcount
            )

    def update_display_name(self, user_id: str, display_name: str) -> User:
        return self._admin.update_display_name(user_id, display_name)

    def update_password(
        self,
        user_id: str,
        password_hash: str,
        *,
        keep_session_id: str | None = None,
    ) -> int:
        return self._admin.update_password(user_id, password_hash, keep_session_id=keep_session_id)

    def list_user_sessions(self, user_id: str) -> list[AuthSession]:
        return self._admin.list_user_sessions(user_id)

    def revoke_session_by_id(self, user_id: str, session_id: str) -> bool:
        return self._admin.revoke_session_by_id(user_id, session_id)

    def revoke_other_sessions(self, user_id: str, *, keep_session_id: str) -> int:
        return self._admin.revoke_other_sessions(user_id, keep_session_id=keep_session_id)

    def touch_session_seen(self, session_id: str, *, last_seen_at: str) -> None:
        self._admin.touch_session_seen(session_id, last_seen_at=last_seen_at)

    def list_users(self) -> list[User]:
        return self._admin.list_users()

    def set_user_active(self, user_id: str, *, is_active: bool) -> User:
        return self._admin.set_user_active(user_id, is_active=is_active)

"""Immutable domain models for user authentication, sessions, invites, and daily AI quotas."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

UserRole = Literal["admin", "member"]
QuotaKind = Literal["llm", "tts", "stt", "image"]
QuotaDenyReason = Literal[
    "ok",
    "daily_budget_exceeded",
    "daily_ai_call_limit_exceeded",
    "daily_image_limit_exceeded",
]

LEGACY_USER_ID = "legacy_owner"


def generate_user_id() -> str:
    """Generate a unique tenant-scoped user identifier."""
    return f"usr_{uuid.uuid4().hex[:12]}"


def generate_child_id() -> str:
    """Generate a unique child profile identifier."""
    return f"ch_{uuid.uuid4().hex[:12]}"


def generate_session_id() -> str:
    """Generate a unique auth session identifier."""
    return f"ses_{uuid.uuid4().hex[:12]}"


def generate_invite_id() -> str:
    """Generate a unique invite code record identifier."""
    return f"inv_{uuid.uuid4().hex[:12]}"


class PublicUser(BaseModel):
    """Safe user profile exposed in API responses (never contains password hashes)."""

    model_config = ConfigDict(frozen=True)

    id: str
    username: str
    display_name: str
    role: UserRole = "member"
    created_at: str = ""


class Principal(BaseModel):
    """Authenticated caller identity attached to every protected request."""

    model_config = ConfigDict(frozen=True)

    user_id: str
    username: str
    display_name: str
    role: UserRole = "member"
    session_id: str = ""
    is_legacy_owner: bool = False

    @property
    def is_admin(self) -> bool:
        return self.role == "admin"

    def to_public_user(self, *, created_at: str = "") -> PublicUser:
        return PublicUser(
            id=self.user_id,
            username=self.username,
            display_name=self.display_name,
            role=self.role,
            created_at=created_at,
        )


class User(BaseModel):
    """Persisted user account record (password_hash must never be returned to clients)."""

    model_config = ConfigDict(frozen=True)

    id: str
    username: str
    display_name: str
    password_hash: str = Field(repr=False)
    role: UserRole = "member"
    is_active: bool = True
    created_at: str
    updated_at: str
    last_login_at: str | None = None

    @property
    def is_admin(self) -> bool:
        return self.role == "admin"

    def to_public(self) -> PublicUser:
        return PublicUser(
            id=self.id,
            username=self.username,
            display_name=self.display_name,
            role=self.role,
            created_at=self.created_at,
        )

    def to_principal(self, *, session_id: str = "", is_legacy_owner: bool = False) -> Principal:
        return Principal(
            user_id=self.id,
            username=self.username,
            display_name=self.display_name,
            role=self.role,
            session_id=session_id,
            is_legacy_owner=is_legacy_owner,
        )


class AuthSession(BaseModel):
    """Persisted login session storing only the irreversible SHA-256 hash of the cookie token."""

    model_config = ConfigDict(frozen=True)

    id: str
    user_id: str
    token_hash: str = Field(repr=False)
    created_at: str
    expires_at: str
    last_seen_at: str
    user_agent: str = ""
    ip_address: str = ""
    revoked_at: str | None = None

    @property
    def is_revoked(self) -> bool:
        return self.revoked_at is not None

    def to_info(self, *, current_session_id: str = "") -> UserSessionInfo:
        """Project session to safe client view (omitting token_hash)."""
        return UserSessionInfo(
            id=self.id,
            created_at=self.created_at,
            expires_at=self.expires_at,
            last_seen_at=self.last_seen_at,
            user_agent=self.user_agent,
            ip_address=self.ip_address,
            is_current=bool(current_session_id) and self.id == current_session_id,
        )


class UserSessionInfo(BaseModel):
    """Safe active session summary returned to the logged-in user (never contains token_hash)."""

    model_config = ConfigDict(frozen=True)

    id: str
    created_at: str
    expires_at: str
    last_seen_at: str
    user_agent: str = ""
    ip_address: str = ""
    is_current: bool = False


class InviteCode(BaseModel):
    """Database-managed registration invite code created by an administrator."""

    model_config = ConfigDict(frozen=True)

    id: str
    code: str
    note: str = ""
    created_by: str
    max_uses: int = Field(default=1, ge=1)
    used_count: int = Field(default=0, ge=0)
    expires_at: str | None = None
    revoked_at: str | None = None
    created_at: str

    def is_usable(self, *, now: datetime | None = None) -> bool:
        if self.revoked_at is not None:
            return False
        if self.used_count >= self.max_uses:
            return False
        if self.expires_at:
            ref = now if now is not None else datetime.now(UTC)
            if ref.tzinfo is None:
                ref = ref.replace(tzinfo=UTC)
            raw = self.expires_at.strip()
            if raw.endswith("Z"):
                raw = raw[:-1] + "+00:00"
            try:
                exp = datetime.fromisoformat(raw)
            except ValueError:
                return False
            if exp.tzinfo is None:
                exp = exp.replace(tzinfo=UTC)
            if exp <= ref:
                return False
        return True


class UserQuotaPolicy(BaseModel):
    """Per-user daily AI usage limits (0 means unlimited for that dimension)."""

    model_config = ConfigDict(frozen=True)

    daily_budget_usd: float = Field(default=1.0, ge=0.0)
    daily_ai_call_limit: int = Field(default=60, ge=0)
    daily_image_limit: int = Field(default=12, ge=0)


class UserDailyQuota(BaseModel):
    """Snapshot of one user's daily AI usage and effective limits."""

    model_config = ConfigDict(frozen=True)

    user_id: str
    usage_date: str
    ai_calls: int = Field(default=0, ge=0)
    image_calls: int = Field(default=0, ge=0)
    tts_calls: int = Field(default=0, ge=0)
    stt_calls: int = Field(default=0, ge=0)
    estimated_cost_usd: float = Field(default=0.0, ge=0.0)
    budget_limit_usd: float = Field(default=0.0, ge=0.0)
    ai_call_limit: int = Field(default=0, ge=0)
    image_limit: int = Field(default=0, ge=0)

    @property
    def remaining_ai_calls(self) -> int | None:
        if self.ai_call_limit <= 0:
            return None
        return max(0, self.ai_call_limit - self.ai_calls)

    @property
    def remaining_images(self) -> int | None:
        if self.image_limit <= 0:
            return None
        return max(0, self.image_limit - self.image_calls)

    @property
    def remaining_budget_usd(self) -> float | None:
        if self.budget_limit_usd <= 0:
            return None
        return round(max(0.0, self.budget_limit_usd - self.estimated_cost_usd), 6)


class QuotaCheckResult(BaseModel):
    """Result of evaluating whether a user may invoke an AI endpoint right now."""

    model_config = ConfigDict(frozen=True)

    allowed: bool
    reason: QuotaDenyReason = "ok"
    message: str = ""
    retry_after_seconds: int = Field(default=0, ge=0)
    quota: UserDailyQuota

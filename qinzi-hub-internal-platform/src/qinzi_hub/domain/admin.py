"""Immutable domain models for administrator user governance and quota overrides."""

from __future__ import annotations

import math

from pydantic import BaseModel, ConfigDict, Field, field_validator
from qinzi_hub.domain.auth import (
    PublicUser,
    User,
    UserDailyQuota,
    UserQuotaPolicy,
    UserSessionInfo,
)

__all__ = [
    "AdminUserSummary",
    "QuotaOverrideInput",
    "UserSessionInfo",
]


class QuotaOverrideInput(BaseModel):
    """Validated per-user daily AI quota override payload (0 means unlimited for that dimension)."""

    model_config = ConfigDict(frozen=True)

    daily_budget_usd: float = Field(ge=0.0, le=1000.0)
    daily_ai_call_limit: int = Field(ge=0, le=100_000)
    daily_image_limit: int = Field(ge=0, le=10_000)

    @field_validator("daily_budget_usd")
    @classmethod
    def _validate_finite_budget(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("每日预算限额必须为有限数值")
        return round(value, 6)

    def to_policy(self) -> UserQuotaPolicy:
        """Convert validated override input into an immutable UserQuotaPolicy."""
        return UserQuotaPolicy(
            daily_budget_usd=self.daily_budget_usd,
            daily_ai_call_limit=self.daily_ai_call_limit,
            daily_image_limit=self.daily_image_limit,
        )


class AdminUserSummary(PublicUser):
    """Administrator-facing user overview with status, login recency, and effective AI quota."""

    model_config = ConfigDict(frozen=True)

    is_active: bool = True
    last_login_at: str | None = None
    today_quota: UserDailyQuota
    quota_override: UserQuotaPolicy | None = None

    @classmethod
    def from_user(
        cls,
        user: User,
        *,
        today_quota: UserDailyQuota,
        quota_override: UserQuotaPolicy | None = None,
    ) -> AdminUserSummary:
        """Build a safe admin user view from a persisted User record (never exposing password_hash)."""
        return cls(
            id=user.id,
            username=user.username,
            display_name=user.display_name,
            role=user.role,
            created_at=user.created_at,
            is_active=user.is_active,
            last_login_at=user.last_login_at,
            today_quota=today_quota,
            quota_override=quota_override,
        )

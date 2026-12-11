"""Pure per-user daily AI quota guard and non-admin budget summary sanitization."""

from __future__ import annotations

import logging
import math
from datetime import datetime, timedelta

from pydantic import ValidationError
from qinzi_hub.domain.auth import (
    Principal,
    QuotaCheckResult,
    QuotaKind,
    UserDailyQuota,
    UserQuotaPolicy,
)
from qinzi_hub.domain.models import BudgetSummary
from qinzi_hub.time_utils import app_now

QUOTA_OVERRIDE_SETTING_KEY = "quota_override_json"
_LOGGER = logging.getLogger(__name__)


def validate_quota_policy(policy: UserQuotaPolicy) -> UserQuotaPolicy:
    """Validate and normalize a UserQuotaPolicy before persisting or applying it."""
    if not math.isfinite(policy.daily_budget_usd) or policy.daily_budget_usd < 0:
        raise ValueError("每日预算限额必须为非负有限数值")
    if policy.daily_ai_call_limit < 0 or policy.daily_image_limit < 0:
        raise ValueError("每日调用与生图限额必须为非负整数")
    return UserQuotaPolicy(
        daily_budget_usd=round(policy.daily_budget_usd, 6),
        daily_ai_call_limit=policy.daily_ai_call_limit,
        daily_image_limit=policy.daily_image_limit,
    )


def parse_quota_override_json(raw: str | None) -> UserQuotaPolicy | None:
    """Parse persisted quota_override_json; return None safely if empty or malformed."""
    if not raw or not raw.strip():
        return None
    try:
        parsed = UserQuotaPolicy.model_validate_json(raw)
        return validate_quota_policy(parsed)
    except (ValidationError, ValueError) as exc:
        _LOGGER.warning("Ignoring malformed quota_override_json: %s", exc)
        return None


class QuotaExceededError(Exception):
    """Raised when a user reaches their daily AI budget, call limit, or image limit (HTTP 429)."""

    def __init__(self, result: QuotaCheckResult) -> None:
        super().__init__(result.message or "今日 AI 使用额度已达上限")
        self.result = result


def seconds_until_next_day(now: datetime | None = None) -> int:
    """Return positive seconds remaining until the next midnight boundary."""
    ref = now if now is not None else app_now()
    next_midnight = (ref + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    delta = (next_midnight - ref).total_seconds()
    return max(1, math.ceil(delta))


def build_user_quota_view(
    usage: UserDailyQuota,
    policy: UserQuotaPolicy,
) -> UserDailyQuota:
    """Attach effective policy limits onto a user's daily usage snapshot."""
    return UserDailyQuota(
        user_id=usage.user_id,
        usage_date=usage.usage_date,
        ai_calls=usage.ai_calls,
        image_calls=usage.image_calls,
        tts_calls=usage.tts_calls,
        stt_calls=usage.stt_calls,
        estimated_cost_usd=round(usage.estimated_cost_usd, 6),
        budget_limit_usd=policy.daily_budget_usd,
        ai_call_limit=policy.daily_ai_call_limit,
        image_limit=policy.daily_image_limit,
    )


def evaluate_user_quota(
    usage: UserDailyQuota,
    policy: UserQuotaPolicy,
    *,
    kind: QuotaKind = "llm",
    increment_calls: int = 1,
    increment_images: int = 0,
    estimated_cost_usd: float = 0.0,
    now: datetime | None = None,
) -> QuotaCheckResult:
    """Pure pre-flight evaluation of per-user daily AI limits (images, calls, and USD budget)."""
    snapshot = build_user_quota_view(usage, policy)
    retry_after = seconds_until_next_day(now=now)
    added_calls = max(0, increment_calls)
    added_images = max(increment_images, 1 if kind == "image" else 0)
    added_cost = max(0.0, estimated_cost_usd)

    if policy.daily_image_limit > 0 and added_images > 0:
        if snapshot.image_calls + added_images > policy.daily_image_limit:
            return QuotaCheckResult(
                allowed=False,
                reason="daily_image_limit_exceeded",
                message="今日 AI 生图次数已达上限，明天再来创作吧！",
                retry_after_seconds=retry_after,
                quota=snapshot,
            )

    if policy.daily_ai_call_limit > 0 and added_calls > 0:
        if snapshot.ai_calls + added_calls > policy.daily_ai_call_limit:
            return QuotaCheckResult(
                allowed=False,
                reason="daily_ai_call_limit_exceeded",
                message="今日 AI 调用次数已达上限，明天再来体验吧！",
                retry_after_seconds=retry_after,
                quota=snapshot,
            )

    if policy.daily_budget_usd > 0:
        if (
            snapshot.estimated_cost_usd >= policy.daily_budget_usd
            or snapshot.estimated_cost_usd + added_cost > policy.daily_budget_usd
        ):
            return QuotaCheckResult(
                allowed=False,
                reason="daily_budget_exceeded",
                message="今日 AI 额度已用完，明天会自动恢复！",
                retry_after_seconds=retry_after,
                quota=snapshot,
            )

    return QuotaCheckResult(
        allowed=True,
        reason="ok",
        message="",
        retry_after_seconds=0,
        quota=snapshot,
    )


def sanitize_budget_summary_for_principal(
    global_summary: BudgetSummary,
    *,
    principal: Principal,
    user_quota: UserDailyQuota | None = None,
) -> BudgetSummary:
    """Hide server key slots and global spend from non-admin users, exposing only their own quota."""
    if principal.is_admin:
        return global_summary

    user_cost = round(user_quota.estimated_cost_usd, 6) if user_quota is not None else 0.0
    user_budget_limit = user_quota.budget_limit_usd if user_quota is not None else 0.0
    user_calls = user_quota.ai_calls if user_quota is not None else 0

    user_over_budget = False
    if user_quota is not None:
        budget_hit = (
            user_quota.budget_limit_usd > 0
            and user_quota.estimated_cost_usd >= user_quota.budget_limit_usd
        )
        calls_hit = (
            user_quota.ai_call_limit > 0 and user_quota.ai_calls >= user_quota.ai_call_limit
        )
        user_over_budget = budget_hit or calls_hit

    over_budget = user_over_budget
    return BudgetSummary(
        configured_slots=[],
        total_cost_usd=user_cost,
        budget_limit_usd=user_budget_limit,
        over_budget=over_budget,
        call_count=user_calls,
        ai_live=bool(global_summary.configured_slots),
    )

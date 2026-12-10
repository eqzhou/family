"""Unit tests for Phase 1 auth domain, password hashing, session/CSRF, quota, and isolation."""

from __future__ import annotations

from qinzi_hub.domain.auth import (
    Principal,
    UserDailyQuota,
    UserQuotaPolicy,
)
from qinzi_hub.domain.models import BudgetSummary, MaskedSlotSummary
from qinzi_hub.gateway.env_slots import load_auth_runtime_config
from qinzi_hub.safety.quota import (
    evaluate_user_quota,
    sanitize_budget_summary_for_principal,
)


def test_env_runtime_config_and_quota_guard_and_budget_sanitization() -> None:
    fallback_cfg = load_auth_runtime_config({"FAMILY_ACCESS_CODE": "legacy-code"})
    assert fallback_cfg.registration_invite_code == "legacy-code"
    assert fallback_cfg.session_ttl_days == 90

    cfg = load_auth_runtime_config(
        {
            "FAMILY_ACCESS_CODE": "legacy-code",
            "REGISTRATION_INVITE_CODE": "new-invite",
            "SESSION_TTL_DAYS": "30",
            "USER_DAILY_BUDGET_USD": "0.5",
            "USER_DAILY_AI_CALL_LIMIT": "10",
            "USER_DAILY_IMAGE_LIMIT": "2",
        }
    )
    assert cfg.registration_invite_code == "new-invite"
    assert cfg.session_ttl_days == 30
    policy = cfg.to_quota_policy()

    usage = UserDailyQuota(
        user_id="usr_member",
        usage_date="2026-12-10",
        ai_calls=2,
        image_calls=2,
        estimated_cost_usd=0.2,
    )
    img_res = evaluate_user_quota(usage, policy, kind="image")
    assert img_res.allowed is False
    assert img_res.reason == "daily_image_limit_exceeded"
    assert img_res.retry_after_seconds > 0

    call_res = evaluate_user_quota(
        usage.model_copy(update={"ai_calls": 10, "image_calls": 0}), policy, kind="llm"
    )
    assert call_res.allowed is False
    assert call_res.reason == "daily_ai_call_limit_exceeded"

    budget_res = evaluate_user_quota(
        usage.model_copy(update={"ai_calls": 3, "image_calls": 0, "estimated_cost_usd": 0.5}),
        policy,
        kind="llm",
    )
    assert budget_res.allowed is False
    assert budget_res.reason == "daily_budget_exceeded"

    unlimited_res = evaluate_user_quota(
        usage.model_copy(update={"ai_calls": 999, "image_calls": 999, "estimated_cost_usd": 99.0}),
        UserQuotaPolicy(daily_budget_usd=0.0, daily_ai_call_limit=0, daily_image_limit=0),
        kind="image",
    )
    assert unlimited_res.allowed is True

    global_budget = BudgetSummary(
        configured_slots=[
            MaskedSlotSummary(
                slot_label="slot-1",
                masked_key="sk-ab...9999",
                base_url="https://api.openai.com/v1",
                active=True,
            )
        ],
        total_cost_usd=12.34,
        budget_limit_usd=50.0,
        over_budget=False,
        call_count=500,
        ai_live=True,
    )
    admin = Principal(user_id="usr_admin", username="admin", display_name="Admin", role="admin")
    member = Principal(user_id="usr_member", username="mom", display_name="Mom", role="member")

    admin_view = sanitize_budget_summary_for_principal(global_budget, principal=admin)
    assert len(admin_view.configured_slots) == 1
    assert admin_view.total_cost_usd == 12.34

    member_quota = UserDailyQuota(
        user_id="usr_member",
        usage_date="2026-12-10",
        ai_calls=4,
        estimated_cost_usd=0.15,
        budget_limit_usd=1.0,
        ai_call_limit=60,
        image_limit=12,
    )
    member_view = sanitize_budget_summary_for_principal(
        global_budget, principal=member, user_quota=member_quota
    )
    assert member_view.configured_slots == []
    assert member_view.total_cost_usd == 0.15
    assert member_view.budget_limit_usd == 1.0
    assert member_view.call_count == 4
    assert member_view.ai_live is True




def test_member_budget_flags_do_not_reveal_global_exhaustion():
    member = Principal(user_id="usr_member", username="member", display_name="Member", role="member")
    quota = UserDailyQuota(user_id=member.user_id, usage_date="2026-12-10", estimated_cost_usd=0.01, budget_limit_usd=1)
    slot = MaskedSlotSummary(slot_label="s", masked_key="***", base_url="https://example.test", active=True)
    views = [sanitize_budget_summary_for_principal(
        BudgetSummary(configured_slots=[slot], total_cost_usd=99, budget_limit_usd=1,
                      over_budget=over, ai_live=not over, call_count=99),
        principal=member, user_quota=quota) for over in (False, True)]
    assert views[0] == views[1]
    assert views[0].over_budget is False and views[0].ai_live is True
    exhausted = quota.model_copy(update={"estimated_cost_usd": 1})
    assert sanitize_budget_summary_for_principal(
        BudgetSummary(configured_slots=[slot], total_cost_usd=0, budget_limit_usd=1,
                      over_budget=False, ai_live=True, call_count=0),
        principal=member, user_quota=exhausted).over_budget is True

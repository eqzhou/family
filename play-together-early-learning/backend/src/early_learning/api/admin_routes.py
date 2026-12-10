"""Administrator user governance with safe public response models."""

from datetime import date

from early_learning.api.account_routes import clear_request_cookie
from early_learning.api.auth_deps import require_admin, verify_csrf
from early_learning.api.auth_routes import AdminDep
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, model_validator
from qinzi_hub.domain.admin import AdminUserSummary, QuotaOverrideInput
from qinzi_hub.domain.auth import User
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig
from qinzi_hub.repository.ai_usage_repo import AiUsageRepository
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.safety.password import hash_password, validate_password


class StatusReq(BaseModel):
    is_active: bool


class ResetPasswordReq(BaseModel):
    new_password: str


class QuotaReq(BaseModel):
    reset_to_default: bool = False
    daily_budget_usd: float | None = Field(default=None, ge=0, le=1000, allow_inf_nan=False)
    daily_ai_call_limit: int | None = Field(default=None, ge=0, le=100000)
    daily_image_limit: int | None = Field(default=None, ge=0, le=10000)

    @model_validator(mode="after")
    def require_limits(self) -> "QuotaReq":
        if not self.reset_to_default and any(
            value is None
            for value in (
                self.daily_budget_usd,
                self.daily_ai_call_limit,
                self.daily_image_limit,
            )
        ):
            raise ValueError("覆盖配额需提供全部三项限额")
        return self


def build_admin_router(
    repo: AuthRepository, usage: AiUsageRepository, config: AuthRuntimeConfig
) -> APIRouter:
    router = APIRouter(prefix="/api/admin", dependencies=[Depends(require_admin)])
    default = config.to_quota_policy()

    def find_user(user_id: str) -> User:
        user = repo.get_user_by_id(user_id)
        if user is None:
            raise HTTPException(404, detail="未找到用户")
        return user

    def summary_for(user: User) -> AdminUserSummary:
        policy = usage.resolve_user_quota_policy(user.id, default_policy=default)
        return AdminUserSummary.from_user(
            user,
            today_quota=usage.get_daily_usage(user.id, policy=policy),
            quota_override=usage.get_user_quota_override(user.id),
        )

    @router.get("/users")
    def list_users(principal: AdminDep) -> dict[str, object]:
        day = date.today()
        registered = repo.list_users()
        today_usage = usage.list_daily_usage_all(default_policy=default, on_date=day)
        overrides = usage.list_user_quota_overrides()
        users = [
            AdminUserSummary.from_user(
                u, today_quota=today_usage[u.id], quota_override=overrides.get(u.id)
            )
            for u in registered
        ]
        quotas = [u.today_quota for u in users]
        return {
            "users": users,
            "default_quota": default,
            "summary": {
                "usage_date": day.isoformat(),
                "total_users": len(users),
                "active_users": sum(u.is_active for u in users),
                "total_ai_calls": sum(q.ai_calls for q in quotas),
                "total_image_calls": sum(q.image_calls for q in quotas),
                "total_tts_calls": sum(q.tts_calls for q in quotas),
                "total_stt_calls": sum(q.stt_calls for q in quotas),
                "total_estimated_cost_usd": round(sum(q.estimated_cost_usd for q in quotas), 6),
            },
        }

    @router.patch("/users/{user_id}/status", dependencies=[Depends(verify_csrf)])
    def set_status(user_id: str, req: StatusReq, principal: AdminDep) -> dict[str, object]:
        if user_id == principal.user_id and not req.is_active:
            raise HTTPException(400, detail="不能禁用当前登录的管理员账号")
        find_user(user_id)
        return {"user": summary_for(repo.set_user_active(user_id, is_active=req.is_active))}

    @router.post("/users/{user_id}/reset-password", dependencies=[Depends(verify_csrf)])
    def reset_password(
        user_id: str,
        req: ResetPasswordReq,
        principal: AdminDep,
        request: Request,
        response: Response,
    ) -> dict[str, object]:
        find_user(user_id)
        try:
            validate_password(req.new_password)
        except ValueError as exc:
            raise HTTPException(422, detail=str(exc)) from exc
        revoked = repo.update_password(
            user_id, hash_password(req.new_password), keep_session_id=None
        )
        if user_id == principal.user_id:
            clear_request_cookie(request, response)
        return {"reset": True, "user_id": user_id, "revoked_sessions": revoked}

    @router.put("/users/{user_id}/quota", dependencies=[Depends(verify_csrf)])
    def set_quota(user_id: str, req: QuotaReq, principal: AdminDep) -> dict[str, object]:
        find_user(user_id)
        override = (
            None
            if req.reset_to_default
            else QuotaOverrideInput.model_validate(
                req.model_dump(exclude={"reset_to_default"})
            ).to_policy()
        )
        usage.set_user_quota_override(user_id, override)
        policy = usage.resolve_user_quota_policy(user_id, default_policy=default)
        return {
            "user_id": user_id,
            "quota_override": override,
            "effective_quota": usage.get_daily_usage(user_id, policy=policy),
        }

    return router

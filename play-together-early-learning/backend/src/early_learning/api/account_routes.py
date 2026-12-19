"""Authenticated account settings and device session management."""

from early_learning.api.auth_deps import verify_csrf
from early_learning.api.auth_routes import PrincipalDep
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.parent_settings import (
    InvalidParentPinError,
    ParentPinStatus,
    ParentSettingsRepository,
)
from qinzi_hub.safety.password import hash_password, validate_password, verify_password
from qinzi_hub.safety.session_auth import (
    DualDimensionRateLimiter,
    clear_session_cookie,
    extract_client_ip,
    is_secure_request,
)


class DisplayNameReq(BaseModel):
    display_name: str = Field(max_length=64)


class ChangePasswordReq(BaseModel):
    current_password: str = Field(max_length=128)
    new_password: str = Field(max_length=128)


class VerifyParentPinReq(BaseModel):
    pin: str = Field(min_length=1, max_length=16)


class UpdateParentPinReq(BaseModel):
    new_pin: str = Field(min_length=1, max_length=16)
    current_pin: str = Field(default="", max_length=16)
    account_password: str = Field(default="", max_length=128)


class ToggleParentConsoleLockReq(BaseModel):
    enabled: bool
    pin: str = Field(min_length=1, max_length=16)


def clear_request_cookie(request: Request, response: Response) -> None:
    request.state.renewed_session_token = None
    del response.headers["set-cookie"]
    clear_session_cookie(
        response,
        secure=is_secure_request(request.url.scheme, request.headers.get("x-forwarded-proto")),
        clear_legacy_cookie=True,
    )


def build_account_router(
    repo: AuthRepository,
    parent_settings: ParentSettingsRepository | None = None,
    trusted_proxy_ips: tuple[str, ...] = (),
    pin_limiter: DualDimensionRateLimiter | None = None,
) -> APIRouter:
    router = APIRouter(dependencies=[Depends(verify_csrf)])

    @router.patch("/api/auth/me")
    def rename(req: DisplayNameReq, principal: PrincipalDep) -> dict[str, object]:
        try:
            return {
                "user": repo.update_display_name(principal.user_id, req.display_name).to_public()
            }
        except ValueError as exc:
            raise HTTPException(422, detail=str(exc)) from exc

    @router.post("/api/auth/change-password")
    def change_password(req: ChangePasswordReq, principal: PrincipalDep) -> dict[str, object]:
        user = repo.get_user_by_id(principal.user_id)
        if user is None or not verify_password(req.current_password, user.password_hash):
            raise HTTPException(400, detail="当前密码不正确")
        try:
            validate_password(req.new_password)
        except ValueError as exc:
            raise HTTPException(422, detail=str(exc)) from exc
        revoked = repo.update_password(
            principal.user_id,
            hash_password(req.new_password),
            keep_session_id=principal.session_id or None,
        )
        return {"changed": True, "revoked_other_sessions": revoked}

    @router.get("/api/auth/sessions")
    def sessions(principal: PrincipalDep) -> dict[str, object]:
        return {
            "sessions": [
                s.to_info(current_session_id=principal.session_id)
                for s in repo.list_user_sessions(principal.user_id)
            ]
        }

    @router.delete("/api/auth/sessions/{session_id}")
    def revoke(
        session_id: str, principal: PrincipalDep, request: Request, response: Response
    ) -> dict[str, object]:
        if not repo.revoke_session_by_id(principal.user_id, session_id):
            raise HTTPException(404, detail="未找到该设备会话")
        current = session_id == principal.session_id
        if current:
            clear_request_cookie(request, response)
        return {"revoked": True, "id": session_id, "was_current": current}

    @router.post("/api/auth/sessions/revoke-others")
    def revoke_others(principal: PrincipalDep) -> dict[str, int]:
        return {
            "revoked_count": repo.revoke_other_sessions(
                principal.user_id, keep_session_id=principal.session_id
            )
        }

    if parent_settings is not None:
        limiter = pin_limiter or DualDimensionRateLimiter(
            ip_max_attempts=10, username_max_attempts=5, window_seconds=300.0
        )

        def _pin_ip(request: Request) -> str:
            return extract_client_ip(
                request.client.host if request.client else None,
                request.headers.get("x-forwarded-for"),
                trusted_proxies=trusted_proxy_ips,
            )

        def _check_pin_rate(request: Request, user_id: str) -> None:
            allowed, retry = limiter.check(_pin_ip(request), f"pin:{user_id}")
            if not allowed:
                raise HTTPException(
                    status_code=429,
                    detail="家长 PIN 尝试次数过多，请稍后再试",
                    headers={"Retry-After": str(retry)},
                )

        @router.get("/api/parent/pin/status")
        def get_parent_pin_status(principal: PrincipalDep) -> ParentPinStatus:
            return parent_settings.get_status(principal.user_id)

        @router.post("/api/parent/pin/verify")
        def verify_parent_pin(
            req: VerifyParentPinReq, principal: PrincipalDep, request: Request
        ) -> dict[str, object]:
            _check_pin_rate(request, principal.user_id)
            ok = parent_settings.verify_pin(principal.user_id, req.pin)
            if ok:
                limiter.record_success(_pin_ip(request), f"pin:{principal.user_id}")
            else:
                limiter.record_failure(_pin_ip(request), f"pin:{principal.user_id}")
            return {
                "verified": ok,
                "status": parent_settings.get_status(principal.user_id),
            }

        @router.put("/api/parent/pin")
        def update_parent_pin(
            req: UpdateParentPinReq, principal: PrincipalDep, request: Request
        ) -> ParentPinStatus:
            _check_pin_rate(request, principal.user_id)
            pw_ok = False
            if req.account_password:
                user = repo.get_user_by_id(principal.user_id)
                if user is None or not verify_password(req.account_password, user.password_hash):
                    limiter.record_failure(_pin_ip(request), f"pin:{principal.user_id}")
                    raise HTTPException(status_code=400, detail="登录密码不正确")
                pw_ok = True
            try:
                updated = parent_settings.update_pin(
                    principal.user_id,
                    new_pin=req.new_pin,
                    current_pin=req.current_pin,
                    password_verified=pw_ok,
                )
            except InvalidParentPinError as exc:
                limiter.record_failure(_pin_ip(request), f"pin:{principal.user_id}")
                raise HTTPException(status_code=400, detail=str(exc)) from exc
            except ValueError as exc:
                raise HTTPException(status_code=422, detail=str(exc)) from exc
            limiter.record_success(_pin_ip(request), f"pin:{principal.user_id}")
            return updated

        @router.patch("/api/parent/pin/lock")
        def toggle_parent_console_lock(
            req: ToggleParentConsoleLockReq, principal: PrincipalDep, request: Request
        ) -> ParentPinStatus:
            _check_pin_rate(request, principal.user_id)
            try:
                updated = parent_settings.set_console_lock(
                    principal.user_id, enabled=req.enabled, pin=req.pin
                )
            except InvalidParentPinError as exc:
                limiter.record_failure(_pin_ip(request), f"pin:{principal.user_id}")
                raise HTTPException(status_code=400, detail=str(exc)) from exc
            limiter.record_success(_pin_ip(request), f"pin:{principal.user_id}")
            return updated

    return router

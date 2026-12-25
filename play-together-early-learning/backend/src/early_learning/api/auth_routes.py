"""Account and administrator invite HTTP endpoints."""

from __future__ import annotations

from datetime import timedelta
from ipaddress import ip_address
from typing import Annotated

from early_learning.api.auth_deps import (
    extract_session_token,
    get_optional_principal,
    require_admin,
    require_principal,
    verify_csrf,
)
from early_learning.api.schemas import CreateInviteReq, LoginReq, RegisterReq
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from qinzi_hub.domain.auth import Principal, User
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig
from qinzi_hub.repository.ai_usage_repo import AiUsageRepository
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.safety.password import (
    hash_password,
    validate_display_name,
    validate_password,
    validate_username,
    verify_password,
)
from qinzi_hub.safety.session_auth import (
    DualDimensionRateLimiter,
    clear_session_cookie,
    compute_session_expiry,
    extract_client_ip,
    format_utc_iso,
    generate_session_token,
    hash_session_token,
    is_secure_request,
    set_session_cookie,
    utc_now,
)

PrincipalDep = Annotated[Principal, Depends(require_principal)]
AdminDep = Annotated[Principal, Depends(require_admin)]


def allows_local_bootstrap(request: Request) -> bool:
    if "x-forwarded-for" in request.headers or "x-forwarded-host" in request.headers:
        return False
    if request.url.hostname not in {"localhost", "127.0.0.1", "::1", "testserver"}:
        return False
    host = request.client.host if request.client else ""
    if host == "testclient":
        return True
    try:
        return ip_address(host).is_loopback
    except ValueError:
        return False


def build_auth_router(
    repo: AuthRepository,
    usage: AiUsageRepository,
    config: AuthRuntimeConfig,
    *,
    limiter: DualDimensionRateLimiter | None = None,
) -> APIRouter:
    router = APIRouter()
    limiter = limiter or DualDimensionRateLimiter()
    dummy_hash = hash_password("dummy-password-for-timing")

    def client_ip(request: Request) -> str:
        return extract_client_ip(
            request.client.host if request.client else None,
            request.headers.get("x-forwarded-for"),
            trusted_proxies=config.trusted_proxy_ips,
        )

    def check_rate(request: Request, username: str) -> None:
        allowed, retry = limiter.check(client_ip(request), username)
        if not allowed:
            raise HTTPException(
                429, detail="尝试次数过多，请稍后再试", headers={"Retry-After": str(retry)}
            )

    def login_user(user: User, request: Request, response: Response) -> dict[str, object]:
        token = generate_session_token()
        repo.create_session(
            user_id=user.id,
            token_hash=hash_session_token(token),
            expires_at=format_utc_iso(compute_session_expiry(config.session_ttl_days)),
            user_agent=request.headers.get("user-agent", "")[:512],
            ip_address=client_ip(request),
        )
        repo.update_last_login(user.id, logged_in_at=format_utc_iso(utc_now()))
        set_session_cookie(
            response,
            token,
            max_age_seconds=config.session_ttl_days * 86400,
            secure=is_secure_request(request.url.scheme, request.headers.get("x-forwarded-proto")),
        )
        response.headers["Cache-Control"] = "private, no-store"
        limiter.record_success(client_ip(request), user.username)
        return {"authenticated": True, "user": user.to_public()}

    @router.get("/api/auth/status")
    def status(
        request: Request,
        response: Response,
        principal: Annotated[Principal | None, Depends(get_optional_principal)],
    ) -> dict[str, object]:
        response.headers["Cache-Control"] = "private, no-store"
        has_users = repo.count_users() > 0
        user = repo.get_user_by_id(principal.user_id) if principal else None
        local_bootstrap = allows_local_bootstrap(request)
        bootstrap_blocked = (
            not has_users and not config.registration_invite_code and not local_bootstrap
        )
        return {
            "required": True,
            "authenticated": principal is not None,
            "hasUsers": has_users,
            "inviteRequired": bool(config.registration_invite_code)
            or has_users
            or not local_bootstrap,
            "bootstrapBlocked": bootstrap_blocked,
            "user": user.to_public() if user else None,
        }

    @router.post("/api/auth/register", status_code=201, dependencies=[Depends(verify_csrf)])
    def register(req: RegisterReq, request: Request, response: Response) -> dict[str, object]:
        check_rate(request, req.username)
        try:
            username = validate_username(req.username)
            validate_password(req.password)
            name = validate_display_name(req.display_name, fallback=username)
            user = repo.register_user(
                username=username,
                display_name=name,
                password_hash=hash_password(req.password),
                invite_code=req.invite_code,
                env_invite_code=config.registration_invite_code,
                allow_local_bootstrap=allows_local_bootstrap(request),
            )
        except (ValueError, PermissionError, FileExistsError) as exc:
            limiter.record_failure(client_ip(request), req.username)
            code = (
                403
                if isinstance(exc, PermissionError)
                else 409
                if isinstance(exc, FileExistsError)
                else 422
            )
            raise HTTPException(code, detail=str(exc)) from exc
        return login_user(user, request, response)

    @router.post("/api/auth/login", dependencies=[Depends(verify_csrf)])
    def login(req: LoginReq, request: Request, response: Response) -> dict[str, object]:
        check_rate(request, req.username)
        user = repo.get_user_by_username(req.username)
        correct = verify_password(req.password, user.password_hash if user else dummy_hash)
        if not user or not correct:
            limiter.record_failure(client_ip(request), req.username)
            raise HTTPException(401, detail="用户名或密码不正确")
        if not user.is_active:
            limiter.record_failure(client_ip(request), req.username)
            raise HTTPException(403, detail="账号已禁用")
        return login_user(user, request, response)

    @router.post("/api/auth/logout", dependencies=[Depends(verify_csrf)])
    def logout(request: Request, response: Response) -> dict[str, object]:
        token = extract_session_token(request)
        if token:
            repo.revoke_session_by_token_hash(hash_session_token(token))
        clear_session_cookie(
            response,
            clear_legacy_cookie=True,
            secure=is_secure_request(request.url.scheme, request.headers.get("x-forwarded-proto")),
        )
        return {"authenticated": False}

    @router.get("/api/auth/me")
    def me(response: Response, principal: PrincipalDep) -> dict[str, object]:
        response.headers["Cache-Control"] = "private, no-store"
        user = repo.get_user_by_id(principal.user_id)
        if user is None:
            raise HTTPException(401, detail="请先登录账号")
        return {
            "user": user.to_public(),
            "quota": usage.get_effective_daily_usage(
                principal.user_id,
                default_policy=config.to_quota_policy(),
            ),
        }

    @router.get("/api/admin/invites")
    def invites(principal: AdminDep) -> dict[str, object]:
        return {
            "invites": repo.list_invites(),
            "env_invite_configured": bool(config.registration_invite_code),
        }

    @router.post("/api/admin/invites", status_code=201, dependencies=[Depends(verify_csrf)])
    def create_invite(req: CreateInviteReq, principal: AdminDep) -> dict[str, object]:
        expiry = (
            format_utc_iso(utc_now() + timedelta(days=req.expires_in_days))
            if req.expires_in_days
            else None
        )
        try:
            return {
                "invite": repo.create_invite(
                    created_by=principal.user_id,
                    code=req.code,
                    note=req.note,
                    max_uses=req.max_uses,
                    expires_at=expiry,
                )
            }
        except FileExistsError as exc:
            raise HTTPException(409, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(422, detail=str(exc)) from exc

    @router.delete("/api/admin/invites/{invite_id}", dependencies=[Depends(verify_csrf)])
    def revoke_invite(invite_id: str, principal: AdminDep) -> dict[str, object]:
        if not repo.revoke_invite(invite_id):
            raise HTTPException(404, detail="未找到邀请码")
        return {"revoked": True, "id": invite_id}

    return router

"""Authenticated account settings and device session management."""

from early_learning.api.auth_deps import verify_csrf
from early_learning.api.auth_routes import PrincipalDep
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.safety.password import hash_password, validate_password, verify_password
from qinzi_hub.safety.session_auth import clear_session_cookie, is_secure_request


class DisplayNameReq(BaseModel):
    display_name: str = Field(max_length=64)


class ChangePasswordReq(BaseModel):
    current_password: str = Field(max_length=128)
    new_password: str = Field(max_length=128)


def clear_request_cookie(request: Request, response: Response) -> None:
    request.state.renewed_session_token = None
    del response.headers["set-cookie"]
    clear_session_cookie(
        response,
        secure=is_secure_request(request.url.scheme, request.headers.get("x-forwarded-proto")),
        clear_legacy_cookie=True,
    )


def build_account_router(repo: AuthRepository) -> APIRouter:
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

    return router

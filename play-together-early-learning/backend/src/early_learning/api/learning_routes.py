"""Authenticated learning, parent profile, speech and drawing routes."""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from typing import Annotated

from early_learning.api.auth_deps import require_principal, verify_csrf
from early_learning.api.auth_routes import PrincipalDep
from early_learning.api.drawing_routes import build_drawing_router
from early_learning.api.pin_guard import check_pin_rate_limit, require_parent_pin_if_locked
from early_learning.api.printable_routes import build_printable_router
from early_learning.api.schemas import (
    ALLOWED_TTS_VOICES,
    MAX_STT_UPLOAD_BYTES,
    ChildHeartbeatReq,
    CreateChildReq,
    HeartbeatReq,
    StartSessionReq,
    SubmitStepReq,
    SwapDirectorCardReq,
    TTSReq,
    UnlockReq,
    UpdateProfileReq,
)
from early_learning.artwork import remove_owned_drawing_file
from early_learning.orchestrator.models import (
    BootstrapDTO,
    InvalidDirectorOutcome,
    MissionSession,
    ParentDashboardDTO,
    StepSubmissionResult,
    TimeGateLockedError,
)
from early_learning.orchestrator.session import LearningSessionOrchestrator
from early_learning.quota_gateway import QuotaGateway
from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
)
from fastapi.concurrency import run_in_threadpool
from qinzi_hub.domain.auth import Principal
from qinzi_hub.domain.models import ChildProfile
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig
from qinzi_hub.gateway.tts_cache import CachedTTSService
from qinzi_hub.repository.achievement_store import AchievementStore
from qinzi_hub.repository.ai_usage_repo import AiUsageRepository
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.media_store import MediaStore
from qinzi_hub.repository.parent_settings import ParentPinStatus, ParentSettingsRepository
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.safety.guardrails import evaluate_time_gate
from qinzi_hub.safety.quota import sanitize_budget_summary_for_principal
from qinzi_hub.safety.session_auth import DualDimensionRateLimiter


def build_learning_router(
    *,
    repo: SQLiteLearnerRepository,
    orchestrator: LearningSessionOrchestrator,
    gateway_for_user: Callable[[str], QuotaGateway],
    tts_cache_dir: Path,
    drawings_dir: Path,
    auth_repo: AuthRepository,
    usage: AiUsageRepository,
    config: AuthRuntimeConfig,
    parent_settings: ParentSettingsRepository | None = None,
    stars_store: StarsRepository | None = None,
    media_store: MediaStore | None = None,
    achievement_store: AchievementStore | None = None,
    pin_limiter: DualDimensionRateLimiter | None = None,
) -> APIRouter:
    limiter = pin_limiter or DualDimensionRateLimiter(
        ip_max_attempts=10, username_max_attempts=5, window_seconds=300.0
    )
    router = APIRouter(dependencies=[Depends(require_principal), Depends(verify_csrf)])
    router.include_router(
        build_printable_router(repo=repo, orchestrator=orchestrator, stars_store=stars_store)
    )
    router.include_router(
        build_drawing_router(
            repo=repo,
            orchestrator=orchestrator,
            gateway_for_user=gateway_for_user,
            drawings_dir=drawings_dir,
            stars_store=stars_store,
            media_store=media_store,
        )
    )

    def decorate(dto: BootstrapDTO | ParentDashboardDTO, principal: Principal) -> dict[str, object]:
        quota = usage.get_effective_daily_usage(
            principal.user_id,
            default_policy=config.to_quota_policy(),
        )
        user = auth_repo.get_user_by_id(principal.user_id)
        if user is None:
            raise HTTPException(401, detail="请先登录账号")
        pin_status = (
            parent_settings.get_status(principal.user_id)
            if parent_settings is not None
            else ParentPinStatus()
        )
        data = dto.model_dump()
        data.update(
            user=user.to_public(),
            quota=quota,
            parent_pin_status=pin_status,
            budget=sanitize_budget_summary_for_principal(
                dto.budget, principal=principal, user_quota=quota
            ),
        )
        if isinstance(dto, BootstrapDTO) and achievement_store is not None:
            data["star_jar_skins"] = achievement_store.get_active_jar_skins_map(
                principal.user_id, [c.id for c in dto.children]
            )
        return data

    @router.get("/api/bootstrap")
    def get_bootstrap(principal: PrincipalDep, response: Response) -> dict[str, object]:
        response.headers["Cache-Control"] = "private, no-store"
        return decorate(orchestrator.get_bootstrap(principal.user_id), principal)

    @router.post("/api/sessions/start")
    def start_session(principal: PrincipalDep, req: StartSessionReq) -> MissionSession:
        try:
            return orchestrator.start_mission(
                req.child_id,
                user_id=principal.user_id,
                track=req.track,
                resume=req.resume,
                scene=req.scene,
            )
        except TimeGateLockedError as exc:
            raise HTTPException(status_code=423, detail=exc.gate.model_dump()) from exc
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @router.post("/api/sessions/{session_id}/submit")
    def submit_step(
        principal: PrincipalDep, session_id: str, req: SubmitStepReq
    ) -> StepSubmissionResult:
        try:
            return orchestrator.submit_step(
                user_id=principal.user_id,
                session_id=session_id,
                step_id=req.step_id,
                answer=req.answer,
                attempt_number=req.attempt_number,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except InvalidDirectorOutcome as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.post("/api/sessions/{session_id}/steps/{step_id}/swap")
    def swap_director_card(
        principal: PrincipalDep, session_id: str, step_id: str, req: SwapDirectorCardReq
    ) -> dict[str, object]:
        try:
            card = orchestrator.swap_director_card(
                user_id=principal.user_id,
                session_id=session_id,
                step_id=step_id,
                scene=req.scene,
                exclude_titles=req.exclude_titles,
            )
            return {"director_card": card}
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.post("/api/sessions/{session_id}/heartbeat")
    def session_heartbeat(
        principal: PrincipalDep, session_id: str, req: HeartbeatReq
    ) -> dict[str, object]:
        try:
            return {
                "time_gate": orchestrator.record_heartbeat(
                    session_id, req.child_id, req.delta_seconds, user_id=principal.user_id
                )
            }
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @router.post("/api/speech/tts")
    def synthesize_speech(principal: PrincipalDep, req: TTSReq) -> Response:
        tts_service = CachedTTSService(
            gateway=gateway_for_user(principal.user_id),
            cache_dir=tts_cache_dir / principal.user_id,
            shared_cache_dir=tts_cache_dir / "_shared",
        )
        voice = req.voice.strip().lower()
        if voice not in ALLOWED_TTS_VOICES:
            voice = "marin"
        audio = tts_service.speak(req.text, voice=voice, speed=req.speed, style=req.style)
        if audio is None:
            return Response(status_code=204)
        return Response(
            content=audio,
            media_type="audio/mpeg",
            headers={"Cache-Control": "private, max-age=86400"},
        )

    @router.post("/api/speech/stt")
    async def transcribe_speech(
        principal: PrincipalDep,
        audio: UploadFile = File(...),  # noqa: B008
        language: str | None = Form(default=None),
    ) -> dict[str, object]:
        raw_bytes = await audio.read(MAX_STT_UPLOAD_BYTES + 1)
        if len(raw_bytes) > MAX_STT_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="语音文件过大（请控制在 10MB 以内）")
        text = await run_in_threadpool(
            gateway_for_user(principal.user_id).transcribe,
            raw_bytes,
            filename=audio.filename or "speech.webm",
            language=language or None,
        )
        return {"text": text or "", "fallback_required": text is None}

    @router.get("/api/parent/dashboard")
    def get_parent_dashboard(principal: PrincipalDep) -> dict[str, object]:
        return decorate(orchestrator.get_parent_dashboard(principal.user_id), principal)

    @router.post("/api/parent/unlock")
    def unlock_time_gate(
        principal: PrincipalDep, req: UnlockReq, request: Request
    ) -> dict[str, object]:
        ip = check_pin_rate_limit(limiter, request, principal.user_id, config.trusted_proxy_ips)
        try:
            unlocked, gate = orchestrator.unlock_bonus_time(
                principal.user_id, child_id=req.child_id, pin=req.pin, bonus_seconds=req.bonus_seconds
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        if unlocked:
            limiter.record_success(ip, f"pin:{principal.user_id}")
        else:
            limiter.record_failure(ip, f"pin:{principal.user_id}")
        return {"unlocked": unlocked, "time_gate": gate}

    @router.put("/api/parent/profile/{child_id}")
    def update_child_profile(
        principal: PrincipalDep, child_id: str, req: UpdateProfileReq, request: Request
    ) -> ChildProfile:
        try:
            repo.get_child(principal.user_id, child_id)
            require_parent_pin_if_locked(
                parent_settings=parent_settings, pin_limiter=limiter, request=request,
                user_id=principal.user_id, pin=req.parent_pin,
                trusted_proxy_ips=config.trusted_proxy_ips,
                detail="已开启家长门禁，修改孩子档案请先验证家长 PIN",
            )
            return orchestrator.update_profile(
                principal.user_id, child_id, display_name=req.display_name, age_years=req.age_years,
                avatar_emoji=req.avatar_emoji, mode=req.mode, interests=req.interests,
                daily_limit_seconds=req.daily_limit_seconds, math_stage=req.math_stage,
                english_stage=req.english_stage, birth_date=req.birth_date, gender=req.gender,
                hidden_studios=req.hidden_studios, bedtime_hour=req.bedtime_hour,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @router.get("/api/parent/children/{child_id}/history")
    def child_history(
        principal: PrincipalDep, child_id: str, days: Annotated[int, Query(ge=1, le=90)] = 14
    ) -> dict[str, object]:
        repo.get_child(principal.user_id, child_id)
        sessions = repo.list_session_history(principal.user_id, child_id, days=days)
        return {
            "child_id": child_id,
            "days": days,
            "sessions": sessions,
            "reports": repo.list_reports(principal.user_id, child_id, limit=days),
            "summary": {
                "total_elapsed_seconds": sum(s.elapsed_seconds for s in sessions),
                "total_completed_missions": sum(s.completed_missions for s in sessions),
                "active_days": sum(
                    s.elapsed_seconds > 0 or s.completed_missions > 0 for s in sessions
                ),
            },
        }

    @router.post("/api/children/{child_id}/heartbeat")
    def child_heartbeat(
        principal: PrincipalDep, child_id: str, req: ChildHeartbeatReq
    ) -> dict[str, object]:
        child = repo.get_child(principal.user_id, child_id)
        stats = repo.add_elapsed_seconds(principal.user_id, child_id, req.delta_seconds)
        gate = evaluate_time_gate(
            elapsed_seconds=stats.elapsed_seconds,
            limit_seconds=child.daily_limit_seconds,
            bonus_seconds=stats.bonus_seconds,
        )
        return {"child_id": child_id, "session": stats, "time_gate": gate}

    @router.post("/api/parent/children", status_code=201)
    def create_child(req: CreateChildReq, principal: PrincipalDep, request: Request) -> ChildProfile:
        require_parent_pin_if_locked(
            parent_settings=parent_settings, pin_limiter=limiter, request=request,
            user_id=principal.user_id, trusted_proxy_ips=config.trusted_proxy_ips,
            detail="已开启家长门禁，新增孩子档案请先验证家长 PIN",
        )
        return repo.create_child(principal.user_id, **req.model_dump())

    @router.delete("/api/parent/children/{child_id}")
    def delete_child(child_id: str, principal: PrincipalDep, request: Request) -> dict[str, object]:
        require_parent_pin_if_locked(
            parent_settings=parent_settings, pin_limiter=limiter, request=request,
            user_id=principal.user_id, trusted_proxy_ips=config.trusted_proxy_ips,
            detail="已开启家长门禁，删除孩子档案请先验证家长 PIN",
        )
        urls, media_paths = repo.delete_child_with_media(principal.user_id, child_id)
        orchestrator.clear_user_sessions(principal.user_id, child_id=child_id)
        if media_store is not None and media_paths:
            media_store.delete_rel_paths(media_paths)
        for url in urls:
            remove_owned_drawing_file(
                drawings_dir, url, user_id=principal.user_id,
                allow_legacy_root=principal.is_legacy_owner,
            )
        return {"deleted": True, "child_id": child_id}

    return router

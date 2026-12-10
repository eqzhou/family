"""Thin FastAPI transport layer serving API endpoints, family access gate, and static SPA."""

from __future__ import annotations

import mimetypes
from contextlib import asynccontextmanager
from pathlib import Path

from early_learning.api.content_routes import build_content_router
from early_learning.api.english_routes import build_english_router
from early_learning.api.schemas import (
    ALLOWED_TTS_VOICES,
    MAX_STT_UPLOAD_BYTES,
    HeartbeatReq,
    LoginReq,
    MagicCanvasReq,
    StartSessionReq,
    SubmitStepReq,
    TTSReq,
    UnlockReq,
    UpdateProfileReq,
)
from early_learning.artwork import DrawingCreationError
from early_learning.orchestrator.models import TimeGateLockedError
from early_learning.orchestrator.session import LearningSessionOrchestrator
from fastapi import FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from qinzi_hub.gateway.env_slots import load_env_map
from qinzi_hub.gateway.llm_gateway import LLMGateway, OpenAIAdapter
from qinzi_hub.gateway.tts_cache import CachedTTSService
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.storybook_store import StorybookRepository
from qinzi_hub.safety.access_gate import (
    COOKIE_MAX_AGE_SECONDS,
    COOKIE_NAME,
    FamilyAccessGate,
)

mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("application/manifest+json", ".webmanifest")

_PUBLIC_API_PATHS = {"/api/health", "/api/auth/status", "/api/auth/login", "/api/auth/logout"}


def create_app(
    *,
    db_path: Path | None = None,
    gateway: LLMGateway | None = None,
    web_dist_dir: Path | None = None,
    access_passcode: str | None = None,
) -> FastAPI:
    """Create and wire the FastAPI application."""
    repo_root = Path(__file__).resolve().parents[5]
    env_map = load_env_map()
    resolved_db = db_path or (repo_root / "data" / "family_learning.db")
    drawings_dir = resolved_db.parent / "drawings"
    drawings_dir.mkdir(parents=True, exist_ok=True)
    resolved_gateway = gateway or OpenAIAdapter()
    tts_service = CachedTTSService(
        gateway=resolved_gateway, cache_dir=resolved_db.parent / "tts_cache"
    )
    resolved_passcode = (
        access_passcode if access_passcode is not None else env_map.get("FAMILY_ACCESS_CODE", "")
    )
    access_gate = FamilyAccessGate(passcode=resolved_passcode)
    repo = SQLiteLearnerRepository(
        db_path=resolved_db,
        default_pin=env_map.get("PARENT_DEFAULT_PIN", "1234"),
    )
    book_store = StorybookRepository(db_path=resolved_db)
    orchestrator = LearningSessionOrchestrator(
        repo=repo, gateway=resolved_gateway, drawings_dir=drawings_dir
    )

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        await run_in_threadpool(book_store.recover_interrupted_books)
        yield

    app = FastAPI(title="Family AI Early Learning Hub", version="0.2.0", lifespan=lifespan)
    app.add_middleware(GZipMiddleware, minimum_size=1024)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def enforce_family_access_gate(request: Request, call_next):
        path = request.url.path
        if access_gate.enabled and path.startswith("/api/") and path not in _PUBLIC_API_PATHS:
            token = request.cookies.get(COOKIE_NAME)
            if not access_gate.is_cookie_valid(token):
                return JSONResponse(status_code=401, content={"detail": "需要输入家庭访问口令"})
        response = await call_next(request)
        if (
            response.status_code == 200
            and request.method in ("GET", "HEAD")
            and "cache-control" not in response.headers
        ):
            if path.startswith(("/assets/", "/illustrations/")):
                response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
            elif path.startswith("/api/drawings/"):
                response.headers["Cache-Control"] = "private, max-age=31536000, immutable"
            elif path in ("/", "/index.html"):
                response.headers["Cache-Control"] = "no-cache"
        return response

    @app.get("/robots.txt", response_class=PlainTextResponse)
    def robots_txt():
        return "User-agent: *\nDisallow: /\n"

    @app.get("/api/health")
    def healthcheck():
        return {"ok": True}

    @app.get("/api/auth/status")
    def auth_status(request: Request):
        token = request.cookies.get(COOKIE_NAME)
        return {
            "required": access_gate.enabled,
            "authenticated": access_gate.is_cookie_valid(token),
        }

    @app.post("/api/auth/login")
    def auth_login(req: LoginReq, request: Request, response: Response):
        forwarded = request.headers.get("x-forwarded-for", "")
        hops = [h.strip() for h in forwarded.split(",") if h.strip()]
        client_ip = (
            hops[-1]
            if hops
            else (request.client.host if request.client else "unknown")
        )
        if access_gate.is_rate_limited(client_ip):
            raise HTTPException(status_code=429, detail="尝试次数过多，请 5 分钟后再试")
        if not access_gate.verify_passcode(req.passcode, client_ip):
            raise HTTPException(status_code=401, detail="家庭访问口令不正确")
        is_https = (
            request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
        )
        response.set_cookie(
            key=COOKIE_NAME,
            value=access_gate.expected_cookie_token(),
            max_age=COOKIE_MAX_AGE_SECONDS,
            httponly=True,
            samesite="lax",
            secure=is_https,
        )
        return {"authenticated": True}

    @app.post("/api/auth/logout")
    def auth_logout(response: Response):
        response.delete_cookie(key=COOKIE_NAME)
        return {"authenticated": False}

    @app.get("/api/bootstrap")
    def get_bootstrap(response: Response):
        response.headers["Cache-Control"] = "private, no-store"
        return orchestrator.get_bootstrap()

    @app.post("/api/sessions/start")
    def start_session(req: StartSessionReq):
        try:
            return orchestrator.start_mission(req.child_id, track=req.track)
        except TimeGateLockedError as exc:
            raise HTTPException(status_code=423, detail=exc.gate.model_dump()) from exc
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.post("/api/sessions/{session_id}/submit")
    def submit_step(session_id: str, req: SubmitStepReq):
        try:
            return orchestrator.submit_step(
                session_id=session_id,
                step_id=req.step_id,
                answer=req.answer,
                attempt_number=req.attempt_number,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.post("/api/sessions/{session_id}/heartbeat")
    def session_heartbeat(session_id: str, req: HeartbeatReq):
        try:
            return {"time_gate": orchestrator.record_heartbeat(session_id, req.child_id, req.delta_seconds)}
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.post("/api/magic-canvas")
    def create_magic_sticker(req: MagicCanvasReq):
        try:
            return orchestrator.create_magic_sticker(
                child_id=req.child_id,
                number_word=req.number_word,
                color_word=req.color_word,
                noun_word=req.noun_word,
                prep_phrase=req.prep_phrase,
                custom_idea=req.custom_idea,
                sketch_data_url=req.sketch_data_url,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except DrawingCreationError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

    @app.post("/api/speech/tts")
    def synthesize_speech(req: TTSReq):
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

    @app.post("/api/speech/stt")
    async def transcribe_speech(
        audio: UploadFile = File(...),  # noqa: B008
        language: str | None = Form(default=None),
    ):
        raw_bytes = await audio.read(MAX_STT_UPLOAD_BYTES + 1)
        if len(raw_bytes) > MAX_STT_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="语音文件过大（请控制在 10MB 以内）")
        text = await run_in_threadpool(
            resolved_gateway.transcribe,
            raw_bytes,
            filename=audio.filename or "speech.webm",
            language=language or None,
        )
        return {"text": text or "", "fallback_required": text is None}

    @app.get("/api/parent/dashboard")
    def get_parent_dashboard():
        return orchestrator.get_parent_dashboard()

    @app.post("/api/parent/unlock")
    def unlock_time_gate(req: UnlockReq):
        try:
            unlocked, gate = orchestrator.unlock_bonus_time(
                child_id=req.child_id, pin=req.pin, bonus_seconds=req.bonus_seconds
            )
            return {"unlocked": unlocked, "time_gate": gate}
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.put("/api/parent/profile/{child_id}")
    def update_child_profile(child_id: str, req: UpdateProfileReq):
        try:
            return orchestrator.update_profile(
                child_id,
                display_name=req.display_name,
                mode=req.mode,
                interests=req.interests,
                daily_limit_seconds=req.daily_limit_seconds,
                math_stage=req.math_stage,
                english_stage=req.english_stage,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.get("/api/stickers/{child_id}")
    def list_stickers(child_id: str):
        try:
            _ = repo.get_child(child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        return orchestrator.list_child_stickers(child_id)

    @app.delete("/api/stickers/{child_id}/{sticker_id}")
    def delete_sticker(child_id: str, sticker_id: str):
        orchestrator.delete_child_sticker(child_id, sticker_id)
        return {"deleted": True}

    @app.get("/api/printable/{child_id}")
    def get_printable_worksheet(child_id: str):
        try:
            return orchestrator.get_printable_worksheet(child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    app.include_router(
        build_content_router(
            repo=repo,
            book_store=book_store,
            gateway=resolved_gateway,
            drawings_dir=drawings_dir,
        )
    )
    app.include_router(
        build_english_router(
            repo=repo,
            gateway=resolved_gateway,
        )
    )

    app.mount("/api/drawings", StaticFiles(directory=str(drawings_dir)), name="magic_drawings")
    dist = web_dist_dir or (repo_root / "play-together-early-learning" / "web" / "dist")
    if dist.is_dir():
        app.mount("/", StaticFiles(directory=str(dist), html=True), name="web_spa")

    return app


def __getattr__(name: str):
    # Keep the original ASGI import target usable without opening the family DB
    # when a caller only imports the testable application factory.
    if name == "app":
        app = create_app()
        globals()["app"] = app
        return app
    raise AttributeError(name)

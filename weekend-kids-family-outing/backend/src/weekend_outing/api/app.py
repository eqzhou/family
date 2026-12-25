"""Standalone FastAPI application for Weekend Outing (周末亲子) on qinzi-hub."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig, load_auth_runtime_config, load_env_map
from qinzi_hub.gateway.llm_gateway import LLMGateway, OpenAIAdapter
from qinzi_hub.gateway.quota_wrapper import QuotaLimitedGateway
from qinzi_hub.repository.ai_usage_repo import AiUsageRepository
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.media_store import MediaStore
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.safety.standalone_app import configure_standalone_app

from weekend_outing.api.routes import build_weekend_outing_router
from weekend_outing.store import WeekendOutingStore


def create_app(
    *,
    db_path: Path | None = None,
    gateway: LLMGateway | None = None,
    auth_config: AuthRuntimeConfig | None = None,
) -> FastAPI:
    """Compose standalone Weekend Outing API sharing the qinzi-hub SQLite & session contract."""
    repo_root = Path(__file__).resolve().parents[4]
    env_map = load_env_map()
    config = auth_config or load_auth_runtime_config(env_map)
    resolved_db = db_path or (repo_root / "data" / "family_learning.db")
    resolved_gateway = gateway or OpenAIAdapter()

    repo = SQLiteLearnerRepository(resolved_db)
    auth_repo = AuthRepository(resolved_db)
    usage_repo = AiUsageRepository(resolved_db)
    stars_store = StarsRepository(resolved_db)
    outing_store = WeekendOutingStore(resolved_db)
    media_store = MediaStore(resolved_db, resolved_db.parent / "media")

    def gateway_for_user(user_id: str) -> QuotaLimitedGateway:
        return QuotaLimitedGateway(resolved_gateway, usage_repo, config.to_quota_policy(), user_id)

    app = FastAPI(title="Weekend Outing · 周末亲子出游副驾驶", version="0.1.0")
    require_principal, verify_csrf = configure_standalone_app(
        app, auth_repo=auth_repo, config=config, include_quota_handler=True
    )

    @app.get("/api/health")
    def healthcheck() -> dict[str, object]:
        return {"ok": True, "product": "weekend-kids-family-outing"}

    app.include_router(
        build_weekend_outing_router(
            repo=repo,
            outing_store=outing_store,
            gateway_for_user=gateway_for_user,
            stars_store=stars_store,
            media_store=media_store,
            require_principal_dep=require_principal,
            verify_csrf_dep=verify_csrf,
        )
    )
    return app

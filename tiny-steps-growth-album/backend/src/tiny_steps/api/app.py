"""Standalone FastAPI application for Tiny Steps (小脚印) reusing qinzi-hub platform core."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig, load_auth_runtime_config, load_env_map
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.media_store import MediaStore
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.repository.storybook_store import StorybookRepository
from qinzi_hub.safety.standalone_app import configure_standalone_app

from tiny_steps.api.routes import build_growth_album_router
from tiny_steps.service import GrowthMilestoneStore


def create_app(
    *,
    db_path: Path | None = None,
    auth_config: AuthRuntimeConfig | None = None,
) -> FastAPI:
    """Compose standalone Tiny Steps API sharing the qinzi-hub SQLite & session contract."""
    repo_root = Path(__file__).resolve().parents[4]
    env_map = load_env_map()
    config = auth_config or load_auth_runtime_config(env_map)
    resolved_db = db_path or (repo_root / "data" / "family_learning.db")

    repo = SQLiteLearnerRepository(resolved_db)
    auth_repo = AuthRepository(resolved_db)
    book_store = StorybookRepository(resolved_db)
    stars_store = StarsRepository(resolved_db)
    milestone_store = GrowthMilestoneStore(resolved_db)
    media_store = MediaStore(resolved_db, resolved_db.parent / "media")

    app = FastAPI(title="Tiny Steps · 小脚印成长时间轴", version="0.1.0")
    require_principal, verify_csrf = configure_standalone_app(
        app, auth_repo=auth_repo, config=config
    )

    @app.get("/api/health")
    def healthcheck() -> dict[str, object]:
        return {"ok": True, "product": "tiny-steps-growth-album"}

    app.include_router(
        build_growth_album_router(
            repo=repo,
            milestone_store=milestone_store,
            book_store=book_store,
            stars_store=stars_store,
            media_store=media_store,
            require_principal_dep=require_principal,
            verify_csrf_dep=verify_csrf,
        )
    )
    return app

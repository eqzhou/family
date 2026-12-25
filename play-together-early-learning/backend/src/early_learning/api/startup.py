"""Startup hydration helpers for the main FastAPI application lifespan."""

from __future__ import annotations

import logging
from pathlib import Path

from qinzi_hub.repository.ai_usage_summary import get_global_daily_spend

logger = logging.getLogger(__name__)


def hydrate_gateway_daily_budget(db_path: Path, gateway: object) -> tuple[float, int]:
    """Hydrate gateway daily budget tracker from persisted ai_usage_daily ledger."""
    hydrate = getattr(gateway, "hydrate_daily_usage", None)
    if not callable(hydrate):
        return 0.0, 0
    cost_usd, image_calls = get_global_daily_spend(db_path)
    hydrate(cost_usd, image_calls)
    logger.info(
        "Hydrated daily AI budget ledger: spend_usd=%.6f image_calls=%d",
        cost_usd,
        image_calls,
    )
    return cost_usd, image_calls

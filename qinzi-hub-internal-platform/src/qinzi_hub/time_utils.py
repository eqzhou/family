"""Timezone-aware calendar-day clock utilities (defaults to Asia/Shanghai)."""

from __future__ import annotations

import os
from datetime import UTC, date, datetime, tzinfo
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

DEFAULT_APP_TIMEZONE = "Asia/Shanghai"


def app_timezone() -> tzinfo:
    """Resolve configured IANA timezone for calendar-day rollover (default Asia/Shanghai)."""
    raw = (os.environ.get("APP_TIMEZONE") or DEFAULT_APP_TIMEZONE).strip() or DEFAULT_APP_TIMEZONE
    try:
        return ZoneInfo(raw)
    except ZoneInfoNotFoundError:
        return UTC


def app_now() -> datetime:
    """Return current timezone-aware datetime in the application calendar timezone."""
    return datetime.now(app_timezone())


def app_today() -> date:
    """Return today's calendar date in the application timezone."""
    return app_now().date()

"""Timezone-aware calendar-day clock utilities (defaults to Asia/Shanghai)."""

from __future__ import annotations

import logging
import os
from datetime import UTC, date, datetime, tzinfo
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

DEFAULT_APP_TIMEZONE = "Asia/Shanghai"
_LOG = logging.getLogger(__name__)
_WARNED_MISSING_TZ: set[str] = set()


def app_timezone() -> tzinfo:
    """Resolve configured IANA timezone for calendar-day rollover (default Asia/Shanghai)."""
    raw = (os.environ.get("APP_TIMEZONE") or DEFAULT_APP_TIMEZONE).strip() or DEFAULT_APP_TIMEZONE
    try:
        return ZoneInfo(raw)
    except ZoneInfoNotFoundError:
        if raw not in _WARNED_MISSING_TZ:
            _WARNED_MISSING_TZ.add(raw)
            _LOG.warning("Timezone %r not found; falling back to UTC", raw)
        return UTC


def app_now() -> datetime:
    """Return current timezone-aware datetime in the application calendar timezone."""
    return datetime.now(app_timezone())


def app_today() -> date:
    """Return today's calendar date in the application timezone."""
    return app_now().date()

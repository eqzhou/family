"""Unit tests for tenant-isolated Parent PIN & console lock governance."""

from __future__ import annotations

from pathlib import Path

import pytest
from qinzi_hub.repository.parent_settings import (
    InvalidParentPinError,
    ParentSettingsRepository,
    validate_parent_pin,
)
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository


def test_validate_parent_pin_boundaries() -> None:
    assert validate_parent_pin(" 2580 ") == "2580"
    assert validate_parent_pin("12345678") == "12345678"
    for bad in ("", "123", "123456789", "12a4", "１２３４"):
        with pytest.raises(ValueError):
            validate_parent_pin(bad)


def test_parent_pin_lifecycle_and_eye_care_unlock_integration(tmp_path: Path) -> None:
    db_path = tmp_path / "pin_test.db"
    settings = ParentSettingsRepository(db_path, default_pin="1234")
    repo = SQLiteLearnerRepository(db_path, default_pin="1234")

    user_a = "usr_aaaa11112222"
    user_b = "usr_bbbb33334444"
    child_a = repo.create_child(user_a, display_name="姐姐", age_years=6.0, mode="explorer")

    # Initial state: default PIN works, not marked custom, console lock disabled.
    init_status = settings.get_status(user_a)
    assert not init_status.is_custom_pin
    assert not init_status.console_lock_enabled
    assert settings.verify_pin(user_a, "1234")
    assert not settings.verify_pin(user_a, "9999")

    # First-time customization succeeds without knowing default PIN and unlocks eye-care gate.
    updated = settings.update_pin(user_a, new_pin="6802")
    assert updated.is_custom_pin
    assert settings.verify_pin(user_a, "6802")
    assert not settings.verify_pin(user_a, "1234")
    assert not repo.grant_bonus_seconds(user_a, child_a.id, pin="1234")
    assert repo.grant_bonus_seconds(user_a, child_a.id, pin="6802")

    # Subsequent change requires current custom PIN unless account password was verified.
    with pytest.raises(InvalidParentPinError):
        settings.update_pin(user_a, new_pin="7788", current_pin="0000")
    assert settings.update_pin(user_a, new_pin="7788", current_pin="6802").is_custom_pin
    assert settings.update_pin(user_a, new_pin="8899", password_verified=True).is_custom_pin
    assert settings.verify_pin(user_a, "8899")

    # Console lock requires valid PIN and stays isolated from tenant B.
    with pytest.raises(InvalidParentPinError):
        settings.set_console_lock(user_a, enabled=True, pin="0000")
    locked = settings.set_console_lock(user_a, enabled=True, pin="8899")
    assert locked.console_lock_enabled
    assert not settings.get_status(user_b).console_lock_enabled
    assert settings.verify_pin(user_b, "1234")

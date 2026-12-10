"""Unit tests for Phase 1 auth domain, password hashing, session/CSRF, quota, and isolation."""

from __future__ import annotations

from pathlib import Path

import pytest
from early_learning.artwork import (
    remove_owned_drawing_file,
    resolve_user_drawing_path,
    save_user_drawing_file,
)
from early_learning.orchestrator.session import LearningSessionOrchestrator
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository


def test_orchestrator_sessions_isolated_by_user_id_and_eviction(tmp_path: Path) -> None:
    repo = SQLiteLearnerRepository(tmp_path / "orch.db")
    alice_child = repo.create_child(
        "usr_alice", display_name="Alice child", age_years=6, mode="explorer"
    )
    bob_child = repo.create_child("usr_bob", display_name="Bob child", age_years=6, mode="explorer")
    orch = LearningSessionOrchestrator(repo=repo, gateway=DeterministicMockAdapter())

    sess_a = orch.start_mission(alice_child.id, track="math", user_id="usr_alice")
    sess_b = orch.start_mission(bob_child.id, track="math", user_id="usr_bob")

    # Cross-user submit & heartbeat must fail with KeyError
    with pytest.raises(KeyError):
        orch.submit_step(sess_a.session_id, sess_a.steps[0].step_id, "1", user_id="usr_bob")
    with pytest.raises(KeyError):
        orch.record_heartbeat(sess_a.session_id, alice_child.id, 15, user_id="usr_bob")

    # Owner can submit and heartbeat normally
    hb = orch.record_heartbeat(sess_a.session_id, alice_child.id, 15, user_id="usr_alice")
    assert hb.elapsed_seconds >= 15

    # Per-user eviction: Alice creating 10 sessions must not evict Bob's session
    for _ in range(10):
        orch.start_mission(alice_child.id, track="math", user_id="usr_alice")
    bob_hb = orch.record_heartbeat(sess_b.session_id, bob_child.id, 10, user_id="usr_bob")
    assert bob_hb.elapsed_seconds == 10
    assert repo.get_session_stats("usr_alice", alice_child.id).elapsed_seconds == 15
    assert orch.clear_user_sessions("usr_bob") == 1


def test_artwork_user_isolation_legacy_fallback_and_traversal_defense(tmp_path: Path) -> None:
    drawings = tmp_path / "drawings"
    drawings.mkdir()
    outside = tmp_path / "secret.txt"
    outside.write_text("top-secret", encoding="utf-8")

    # Save under user_a and verify user_b cannot resolve it
    saved_path, api_url = save_user_drawing_file(
        drawings, user_id="usr_alice", filename="stk-1.webp", content=b"alice-img"
    )
    assert saved_path == (drawings / "usr_alice" / "stk-1.webp").resolve()
    assert api_url == "/api/drawings/stk-1.webp"
    assert (
        resolve_user_drawing_path(drawings, user_id="usr_alice", filename="stk-1.webp")
        == saved_path
    )
    assert resolve_user_drawing_path(drawings, user_id="usr_bob", filename="stk-1.webp") is None

    # Legacy root file is readable ONLY when allow_legacy_root_fallback=True
    legacy_file = drawings / "old-book-p1.webp"
    legacy_file.write_bytes(b"legacy-img")
    assert (
        resolve_user_drawing_path(
            drawings,
            user_id="usr_bob",
            filename="old-book-p1.webp",
            allow_legacy_root_fallback=False,
        )
        is None
    )
    assert (
        resolve_user_drawing_path(
            drawings,
            user_id="usr_admin",
            filename="old-book-p1.webp",
            allow_legacy_root_fallback=True,
        )
        == legacy_file.resolve()
    )

    # Path traversal and symlink escape are strictly blocked
    for bad_name in ("../secret.txt", "sub/a.webp", "..", ".hidden", "a\\b.webp"):
        with pytest.raises(ValueError):
            save_user_drawing_file(drawings, user_id="usr_alice", filename=bad_name, content=b"x")
        with pytest.raises(ValueError):
            resolve_user_drawing_path(drawings, user_id="usr_alice", filename=bad_name)
    for bad_uid in ("../other", "a/b", ".dot", "usr.dot"):
        with pytest.raises(ValueError):
            save_user_drawing_file(drawings, user_id=bad_uid, filename="ok.webp", content=b"x")

    escape_link = drawings / "usr_alice" / "escape.webp"
    escape_link.symlink_to(outside)
    assert resolve_user_drawing_path(drawings, user_id="usr_alice", filename="escape.webp") is None

    # Non-owner delete cannot remove Alice's file or legacy root file
    remove_owned_drawing_file(drawings, "/api/drawings/stk-1.webp", user_id="usr_bob")
    assert saved_path.is_file()
    remove_owned_drawing_file(drawings, "/api/drawings/old-book-p1.webp", user_id="usr_bob")
    assert legacy_file.is_file()
    remove_owned_drawing_file(drawings, "/api/drawings/../secret.txt", user_id="usr_alice")
    assert outside.is_file()

    # Owner delete removes own file cleanly
    remove_owned_drawing_file(drawings, "/api/drawings/stk-1.webp", user_id="usr_alice")
    assert not saved_path.exists()

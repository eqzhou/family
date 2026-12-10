"""End-to-end account, CSRF, tenant isolation and daily AI quota HTTP regressions."""

from datetime import timedelta

from auth_api_support import accounts, add_child
from fastapi.testclient import TestClient
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.safety.session_auth import format_utc_iso, hash_session_token, utc_now


def test_cross_user_all_child_routes_sessions_drawings_and_delete_cleanup(tmp_path):
    app, alice, bob, admin, member, gateway = accounts(tmp_path)
    child = add_child(alice)
    session = alice.post("/api/sessions/start", json={"child_id": child, "track": "math"}).json()
    sticker = alice.post("/api/magic-canvas", json={"child_id": child}).json()
    assert alice.get(sticker["image_url"]).content == b"image"
    assert bob.get(sticker["image_url"]).status_code == 404
    assert TestClient(app).get(sticker["image_url"]).status_code == 401
    legacy = tmp_path / "drawings" / "old.webp"
    legacy.write_bytes(b"old")
    assert alice.get("/api/drawings/old.webp").content == b"old"
    assert bob.get("/api/drawings/old.webp").status_code == 404
    assert bob.get("/api/drawings/..%5Csecret").status_code == 404
    routes = [
        ("get", f"/api/vocab/{child}", None),
        ("get", f"/api/printable/{child}", None),
        ("get", f"/api/stickers/{child}", None),
        ("get", f"/api/storybooks/{child}", None),
        ("post", f"/api/vocab/{child}/practice", {"word_id": "cat"}),
        ("post", "/api/sessions/start", {"child_id": child}),
        ("post", "/api/magic-canvas", {"child_id": child}),
        ("post", "/api/storybooks/generate", {"child_id": child, "custom_idea": "小熊散步"}),
        ("put", f"/api/parent/profile/{child}", {"display_name": "stolen"}),
        ("delete", f"/api/parent/children/{child}", None),
        (
            "post",
            f"/api/english/{child}/roleplay/reply",
            {"scenario_id": "shop", "child_utterance": "hello"},
        ),
        ("post", f"/api/english/{child}/lab/record", {"skill_id": "cat"}),
        ("post", f"/api/math-labs/{child}/record", {"skill_id": "count"}),
        ("get", f"/api/math-labs/{child}/challenge", None),
        ("delete", f"/api/stickers/{child}/{sticker['id']}", None),
        ("post", "/api/parent/unlock", {"child_id": child, "pin": "1234"}),
        (
            "post",
            f"/api/sessions/{session['session_id']}/submit",
            {"step_id": session["steps"][0]["step_id"], "answer": "1"},
        ),
        ("post", f"/api/sessions/{session['session_id']}/heartbeat", {"child_id": child}),
    ]
    for method, url, body in routes:
        assert bob.request(method, url, json=body).status_code == 404, (method, url)
    book = alice.post(
        "/api/storybooks/generate",
        json={"child_id": child, "custom_idea": "小熊散步", "wait_for_images": True},
    ).json()
    for method, url in [
        ("get", f"/api/storybooks/{child}/{book['id']}"),
        ("delete", f"/api/storybooks/{child}/{book['id']}"),
        ("post", f"/api/storybooks/{child}/{book['id']}/pages/1/repaint"),
    ]:
        assert bob.request(method, url).status_code == 404
    db = tmp_path / "api.db"
    with open_sqlite_connection(db) as conn:
        conn.execute(
            "INSERT OR REPLACE INTO user_settings (user_id,key,value) VALUES (?, 'parent_pin', '9999')",
            (admin["id"],),
        )
    bob_child = add_child(bob)
    assert bob.post("/api/parent/unlock", json={"child_id": bob_child, "pin": "1234"}).json()[
        "unlocked"
    ]
    assert not bob.post("/api/parent/unlock", json={"child_id": bob_child, "pin": "9999"}).json()[
        "unlocked"
    ]
    assert alice.delete(f"/api/parent/children/{child}").status_code == 200
    assert alice.get(sticker["image_url"]).status_code == 404
    assert all(alice.get(page["image_url"]).status_code == 404 for page in book["pages"])
    assert (
        alice.post(
            f"/api/sessions/{session['session_id']}/heartbeat", json={"child_id": child}
        ).status_code
        == 404
    )
    assert bob.get("/api/bootstrap").json()["children"][0]["id"] == bob_child

def test_file_and_audio_responses_preserve_sliding_cookie(tmp_path):
    app, alice, bob, admin, member, gateway = accounts(tmp_path)
    child = add_child(alice)
    sticker = alice.post("/api/magic-canvas", json={"child_id": child}).json()
    token = alice.cookies.get("family_session")
    for url, body in [(sticker["image_url"], None), ("/api/speech/tts", {"text": "hello"})]:
        with open_sqlite_connection(tmp_path / "api.db") as conn:
            conn.execute(
                "UPDATE auth_sessions SET expires_at=? WHERE token_hash=?",
                (format_utc_iso(utc_now() + timedelta(days=1)), hash_session_token(token)),
            )
        response = alice.get(url) if body is None else alice.post(url, json=body)
        assert response.status_code == 200 and "family_session=" in response.headers["set-cookie"]

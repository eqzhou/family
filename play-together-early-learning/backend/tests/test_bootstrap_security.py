"""Public bootstrap, readiness and authenticated artwork cache regressions."""

import json
import subprocess
import sys
from pathlib import Path
from unittest.mock import patch

import pytest
from auth_api_support import CSRF, TEST_PASSPHRASE, LiveMock, accounts, add_child
from early_learning.api.app import create_app
from fastapi.testclient import TestClient
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig
from qinzi_hub.repository.schema import SCHEMA_SQL
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection


@pytest.mark.parametrize(
    "headers,client_host",
    [
        ({"Host": "public.example"}, "testclient"),
        ({"X-Forwarded-For": "198.51.100.1"}, "127.0.0.1"),
        ({"X-Forwarded-Host": "public.example"}, "127.0.0.1"),
        ({}, "198.51.100.1"),
    ],
)
def test_unconfigured_upgrade_rejects_remote_bootstrap(tmp_path, headers, client_host):
    db = tmp_path / "upgrade.db"
    legacy_sql = SCHEMA_SQL.replace("    user_id TEXT NOT NULL DEFAULT 'legacy_owner',\n", "").replace("    created_at TEXT NOT NULL DEFAULT '',\n", "")
    with open_sqlite_connection(db) as conn:
        conn.executescript(legacy_sql)
        conn.execute("INSERT INTO children VALUES ('sister','姐姐',6,'explorer','🌟','[]','M0','E0',900)")
    app = create_app(
        db_path=db, gateway=LiveMock(), auth_config=AuthRuntimeConfig()
    )
    client = TestClient(app, headers={**CSRF, **headers}, client=(client_host, 1234))
    remote_status = client.get("/api/auth/status").json()
    assert remote_status["inviteRequired"] is True
    assert remote_status["bootstrapBlocked"] is True
    # Keep CSRF same-origin even for a public Host, to exercise bootstrap enforcement.
    client.headers["Origin"] = (
        f"http://{headers.get('X-Forwarded-Host', headers.get('Host', 'testserver'))}"
    )
    result = client.post(
        "/api/auth/register", json={"username": "attacker", "password": TEST_PASSPHRASE}
    )
    assert result.status_code == 403
    assert "REGISTRATION_INVITE_CODE" in result.json()["detail"]
    assert client.get("/api/auth/status").json()["hasUsers"] is False
    with open_sqlite_connection(db) as conn:
        assert conn.execute("SELECT user_id FROM children").fetchone()[0] == "legacy_owner"
    local = TestClient(app, headers=CSRF)
    local_status = local.get("/api/auth/status").json()
    assert local_status["inviteRequired"] is False
    assert local_status["bootstrapBlocked"] is False
    assert (
        local.post(
            "/api/auth/register", json={"username": "owner", "password": TEST_PASSPHRASE}
        ).json()["user"]["role"]
        == "admin"
    )
    assert client.get("/api/auth/status").json()["bootstrapBlocked"] is False


@pytest.mark.parametrize(
    "has_users,invite,allowed", [(False, False, False), (True, False, True), (False, True, True)]
)
def test_release_probe_requires_protected_bootstrap(has_users, invite, allowed):
    root = Path(__file__).resolve().parents[3]
    script = (root / "scripts/activate_family_release.sh").read_text()
    probe = script.split("python3 -c '\n", 1)[1].split("\n'", 1)[0]

    class Reply:
        def __init__(self, url):
            self.url = url

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def read(self):
            return json.dumps(
                {"ok": True}
                if self.url.endswith("health")
                else {
                    "required": True,
                    "authenticated": False,
                    "hasUsers": has_users,
                    "inviteRequired": invite,
                }
            ).encode()

    with patch("urllib.request.urlopen", side_effect=lambda url, **kw: Reply(url)):
        if allowed:
            exec(compile(probe, "readiness", "exec"), {})
        else:
            with pytest.raises(SystemExit):
                exec(compile(probe, "readiness", "exec"), {})


def test_deploy_config_check_blocks_blank_existing_env(tmp_path):
    root = Path(__file__).resolve().parents[3]
    env = tmp_path / "config.env"
    for content, expected in [
        ("# don't break on comment = quote\nFAMILY_ACCESS_CODE=\nREGISTRATION_INVITE_CODE=''\n", 1),
        ("# child's note = ok\nREGISTRATION_INVITE_CODE=secret-test-value\n", 0),
    ]:
        env.write_text(content)
        result = subprocess.run(
            [sys.executable, str(root / "scripts/check_public_bootstrap.py"), str(env)],
            capture_output=True,
        )
        assert result.returncode == expected
        assert b"secret-test-value" not in result.stdout + result.stderr


def test_drawings_never_survive_logout_in_browser_cache(tmp_path):
    app, alice, bob, admin, member, gateway = accounts(tmp_path)
    child = add_child(alice)
    url = alice.post("/api/magic-canvas", json={"child_id": child}).json()["image_url"]
    response = alice.get(url)
    assert response.status_code == 200
    control = response.headers["cache-control"]
    assert "private" in control and "no-store" in control
    assert "immutable" not in control and "max-age" not in control
    assert {v.strip().lower() for v in response.headers["vary"].split(",")} >= {"cookie", "origin"}
    assert alice.post("/api/auth/logout").status_code == 200
    assert alice.get(url).status_code == 401
    assert bob.get(url).status_code == 404

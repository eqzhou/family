#!/usr/bin/env python3
"""Headless Chromium E2E smoke suite against an isolated mock-mode server.

Run with an interpreter that has ``playwright`` installed, e.g.:
  PLAYWRIGHT_BROWSERS_PATH=/Volumes/ExtSSD/Caches/ms-playwright \
    /Volumes/ExtSSD/Tools/playwright-venv/bin/python scripts/smoke_e2e.py
"""

from __future__ import annotations

import argparse
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from playwright.sync_api import Page, Route, expect, sync_playwright


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _wait_for_health(base_url: str, *, timeout_seconds: float = 20.0) -> None:
    deadline = time.monotonic() + timeout_seconds
    last_err: Exception | None = None
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(f"{base_url}/api/health", timeout=2.0) as resp:
                if resp.status == 200:
                    return
        except (OSError, urllib.error.URLError) as exc:
            last_err = exc
        time.sleep(0.25)
    raise RuntimeError(f"Server failed to become ready at {base_url}: {last_err}")


@contextmanager
def _isolated_server(repo_root: Path, web_dist: Path) -> Iterator[str]:
    port = _find_free_port()
    base_url = f"http://127.0.0.1:{port}"
    python_bin = repo_root / ".venv" / "bin" / "python"
    if not python_bin.is_file():
        python_bin = Path(sys.executable)

    with tempfile.TemporaryDirectory(prefix="family-e2e-") as tmp_dir:
        db_path = Path(tmp_dir) / "family_learning.db"
        bootstrap_code = (
            "from pathlib import Path; "
            "import uvicorn; "
            "from early_learning.api.app import create_app; "
            "from qinzi_hub.gateway.env_slots import AuthRuntimeConfig; "
            "from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter; "
            f"app = create_app(db_path=Path({str(db_path)!r}), "
            "gateway=DeterministicMockAdapter(), "
            f"web_dist_dir=Path({str(web_dist)!r}), "
            "auth_config=AuthRuntimeConfig(registration_invite_code='')); "
            f"uvicorn.run(app, host='127.0.0.1', port={port}, log_level='warning')"
        )
        env = os.environ.copy()
        env["TZ"] = "UTC"
        env["APP_TIMEZONE"] = "Asia/Shanghai"
        env["PARENT_DEFAULT_PIN"] = "1234"
        proc = subprocess.Popen(
            [str(python_bin), "-c", bootstrap_code],
            cwd=str(repo_root),
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        try:
            _wait_for_health(base_url)
            yield base_url
        except BaseException:
            proc.terminate()
            output = proc.communicate(timeout=5)[0]
            print(f"[e2e server output]\n{output}", file=sys.stderr)
            raise
        finally:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    proc.kill()


def _track_errors(page: Page) -> tuple[list[str], list[str]]:
    console_errors: list[str] = []
    server_errors: list[str] = []

    def on_console(msg: object) -> None:
        if getattr(msg, "type", "") == "error":
            text = str(getattr(msg, "text", ""))
            # Ignore expected failed-resource noise only when explicitly absent; keep strict.
            console_errors.append(text)

    def on_pageerror(err: Exception) -> None:
        console_errors.append(f"pageerror: {err}")

    def on_response(resp: object) -> None:
        status = int(getattr(resp, "status", 0))
        url = str(getattr(resp, "url", ""))
        if status >= 500:
            server_errors.append(f"{status} {url}")

    page.on("console", on_console)
    page.on("pageerror", on_pageerror)
    page.on("response", on_response)
    return console_errors, server_errors


def _run_journeys(page: Page, base_url: str, tmp_download_dir: Path) -> None:
    console_errors, server_errors = _track_errors(page)

    # 1. Fresh bootstrap register -> HomeLandingView
    page.goto(base_url, wait_until="networkidle")
    expect(page.get_by_role("heading", name="一起玩 · 家庭启蒙绘本工坊")).to_be_visible()
    page.get_by_label("用户名").fill("parent_e2e")
    page.get_by_label("密码", exact=True).fill("StrongPass123!")
    page.get_by_label("显示名称（可选）").fill("测试家庭")
    page.locator('button[type="submit"]').click()
    expect(page.get_by_text("添加第一个宝贝档案")).to_be_visible(timeout=10_000)

    # 2. Create first child -> automatically enters ChildSubjectHub or Home card
    page.get_by_label("孩子名称").fill("朵朵")
    page.get_by_label("孩子年龄").fill("5.5")
    page.get_by_role("button", name="创建第一个宝贝档案").click()
    expect(page.get_by_text("朵朵").first).to_be_visible(timeout=10_000)
    enter_btn = page.get_by_role("button", name="进入朵朵工坊 →")
    if enter_btn.count() > 0:
        enter_btn.first.click()
    expect(page.get_by_text("绘本共读、故事窝与涂鸦创作")).to_be_visible(timeout=10_000)

    # 3. Companion studios smoke: 故事窝 / 小脚印 / 家庭时光 / 周末亲子
    studio_checks = (
        ("睡前哄睡", "返回分科工坊"),
        ("成长时间轴", "工坊"),
        ("亲子打卡", "工坊"),
        ("零屏出游", "返回"),
    )
    for studio_title, back_label in studio_checks:
        studio_btn = page.get_by_role("button", name=studio_title, exact=False).first
        expect(studio_btn).to_be_visible(timeout=10_000)
        hub_depth = page.evaluate("history.state.depth")
        studio_btn.click()
        back_btn = page.get_by_role("button", name=back_label, exact=True).first
        expect(back_btn).to_be_visible(timeout=10_000)
        if studio_title == "睡前哄睡":
            page.go_back()
            expect(studio_btn).to_be_visible()
            page.go_forward()
            expect(back_btn).to_be_visible()
            expect(page.locator("html")).to_have_attribute("data-theme", "bedtime")
        back_btn.click()
        expect(page.get_by_text("家庭时光陪伴与小脚印成长册")).to_be_visible(timeout=10_000)

        assert page.evaluate("history.state.depth") == hub_depth
        assert page.evaluate("window.scrollY") == 0

    # 4. Return home -> Parent Console -> Security tab -> Household ZIP export
    page.get_by_role("button", name="返回门厅").click()
    expect(page.get_by_role("button", name="学习档案与打印台")).to_be_visible(timeout=10_000)
    page.get_by_role("button", name="学习档案与打印台").click()
    expect(page.get_by_role("heading", name="学习档案、心愿台与打印中心")).to_be_visible(
        timeout=10_000
    )
    security_tab = page.get_by_role("button", name="账号与设备安全", exact=False)
    expect(security_tab.first).to_be_visible(timeout=10_000)
    security_tab.first.click()
    export_btn = page.get_by_role("button", name="导出家庭数据", exact=False)
    expect(export_btn.first).to_be_visible(timeout=10_000)
    with page.expect_download(timeout=15_000) as dl_info:
        export_btn.first.click()
    download = dl_info.value
    dest = tmp_download_dir / download.suggested_filename
    download.save_as(str(dest))
    with zipfile.ZipFile(dest, "r") as zf:
        names = set(zf.namelist())
        assert "manifest.json" in names, f"ZIP missing manifest.json: {names}"
        assert "data/user_profile.json" in names, f"ZIP missing user_profile.json: {names}"
        assert "data/children.json" in names, f"ZIP missing children.json: {names}"
        assert "朵朵" in zf.read("data/children.json").decode("utf-8"), "Export missing child 朵朵"

    # 4b. Verify Service Worker asset is served cleanly from built dist
    sw_resp = page.request.get(f"{base_url}/sw.js")
    assert sw_resp.status == 200, f"Expected /sw.js 200, got {sw_resp.status}"
    assert "CLEAR_USER_CACHES" in sw_resp.text(), "/sw.js missing CLEAR_USER_CACHES handler"

    # Restoring a worksheet directly after leaving the parent area must re-lock it.
    page.get_by_label("验证家长 PIN 切换门禁").fill("1234")
    page.get_by_role("button", name="开启门禁").click()
    expect(page.get_by_role("button", name="关闭门禁")).to_be_visible()
    page.get_by_role("button", name="孩子档案与成长").click()
    page.get_by_role("button", name="打印 A4 练习纸").click()
    worksheet = page.get_by_role("button", name="返回学习档案与打印台")
    expect(worksheet).to_be_visible()
    page.evaluate("history.go(-2)")
    expect(page.get_by_role("button", name="学习档案与打印台")).to_be_visible()
    page.evaluate("history.go(2)")
    pin_field = page.get_by_label("家长数字 PIN 码")
    expect(pin_field).to_be_visible()
    expect(worksheet).not_to_be_visible()

    # A successful response from a cancelled dialog cannot unlock a new one.
    def cancel_before_reply(route: Route) -> None:
        page.keyboard.press("Escape")
        page.get_by_role("button", name="学习档案与打印台").click()
        expect(pin_field).to_be_visible()
        route.fulfill(json={"verified": True})

    pin_endpoint = "**/api/parent/pin/verify"
    page.route(pin_endpoint, cancel_before_reply, times=1)
    pin_field.fill("1234")
    with page.expect_response(pin_endpoint) as pending:
        page.get_by_role("button", name="确认进入").click()
    pending.value.finished()
    expect(pin_field).to_have_value("")
    pin_field.fill("1234")
    page.get_by_role("button", name="确认进入").click()
    expect(page.get_by_role("button", name="孩子档案与成长")).to_be_visible()
    page.get_by_role("button", name="返回门厅").click()
    page.get_by_role("button", name="学习档案与打印台").click()
    page.get_by_role("button", name="返回陪伴").click()

    # 5. Logout -> Login persistence check
    logout = page.get_by_role("button", name="退出登录", exact=True)
    logout.click()
    dialog = page.get_by_role("dialog", name="要退出登录吗？")
    expect(dialog).to_be_visible()
    dialog.get_by_role("button", name="继续玩").click()
    expect(dialog).not_to_be_visible()
    expect(enter_btn).to_be_visible()
    logout.click()
    dialog.get_by_role("button", name="确认退出").click()
    expect(page.get_by_role("heading", name="一起玩 · 家庭启蒙绘本工坊")).to_be_visible(
        timeout=10_000
    )
    page.get_by_label("用户名").fill("parent_e2e")
    page.get_by_label("密码", exact=True).fill("StrongPass123!")
    page.locator('button[type="submit"]').click()
    expect(page.get_by_role("button", name="进入朵朵工坊 →")).to_be_visible(timeout=10_000)

    # 6. Simulate returning after a minute, including an account change in another tab.
    def resume_home() -> None:
        page.evaluate("""() => {
            const now = Date.now;
            try {
                Date.now = () => now() - 61000;
                Object.defineProperty(document, 'hidden', {value: true, configurable: true});
                document.dispatchEvent(new Event('visibilitychange'));
            } finally {
                Date.now = now;
                delete document.hidden;
            }
            document.dispatchEvent(new Event('visibilitychange'));
        }""")

    with page.expect_response("**/api/bootstrap") as refreshed:
        resume_home()
    assert refreshed.value.ok
    expect(enter_btn).to_have_count(1)
    for width in (320, 390):
        page.set_viewport_size({"width": width, "height": 844})
        page.evaluate("document.fonts.ready")
        overflow = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        assert int(overflow) <= 1, f"Horizontal overflow at {width}px: {overflow}px"

    def switched_account(route: Route) -> None:
        data = route.fetch().json()
        data["user"]["id"] = "other-account"
        data["children"][0]["display_name"] = "其他家庭的孩子"
        route.fulfill(json=data)

    page.route("**/api/bootstrap", switched_account, times=1)
    resume_home()
    reload_button = page.get_by_role("button", name="重新加载", exact=True)
    expect(reload_button).to_be_visible()
    expect(enter_btn).not_to_be_visible()
    expect(page.get_by_text("其他家庭的孩子")).not_to_be_visible()
    reload_button.click()
    expect(enter_btn).to_be_visible(timeout=10_000)

    assert not server_errors, f"Server 5xx errors encountered: {server_errors}"
    assert not console_errors, f"Browser console/page errors encountered: {console_errors}"


def main() -> int:
    parser = argparse.ArgumentParser(description="Run headless Chromium E2E smoke tests.")
    parser.add_argument(
        "--web-dist",
        type=Path,
        default=None,
        help="Path to built web dist directory (defaults to play-together-early-learning/web/dist)",
    )
    args = parser.parse_args()
    repo_root = Path(__file__).resolve().parents[1]
    web_dist = (args.web_dist or (repo_root / "play-together-early-learning" / "web" / "dist")).resolve()
    if not (web_dist / "index.html").is_file():
        print(f"FAIL: built web dist not found at {web_dist}", file=sys.stderr)
        return 1

    with _isolated_server(repo_root, web_dist) as base_url, tempfile.TemporaryDirectory(
        prefix="family-e2e-dl-"
    ) as dl_tmp:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(
                viewport={"width": 1280, "height": 800},
                accept_downloads=True,
            )
            page = context.new_page()
            try:
                _run_journeys(page, base_url, Path(dl_tmp))
            finally:
                context.close()
                browser.close()
    print("OK: E2E smoke journeys passed (auth, child, 4 companion studios, export ZIP, relogin, mobile viewport)")
    return 0


if __name__ == "__main__":
    sys.exit(main())

"""Child hub journeys for the isolated Playwright smoke suite."""

from playwright.sync_api import Page, Route, expect


def _check_narration_pause(page: Page) -> None:
    # Keep narration pending so this tests cancellation without real audio or TTS.
    page.evaluate("""() => {
        const original = window.fetch;
        window.fetch = (url, options) => {
            if (url !== "/api/speech/tts") return original(url, options);
            window.fetch = original;
            window.narrationSignal = options.signal;
            return new Promise((resolve, reject) => {
                options.signal.addEventListener("abort", () => reject(options.signal.reason));
            });
        };
    }""")
    page.get_by_role("button", name="听听今天可以玩什么").click()
    page.wait_for_function("!!window.narrationSignal")
    page.evaluate("""() => {
        Object.defineProperty(document, 'hidden', {value: true, configurable: true});
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.hidden;
    }""")
    expect(page.get_by_role("button", name="停止朗读")).not_to_be_visible()
    assert page.evaluate("window.narrationSignal.aborted")
    expect(page.get_by_text("点我重试")).not_to_be_visible()


def check_toddler_mode_switch(page: Page) -> None:
    child: dict[str, object] = {}

    def toddler_profile(route: Route) -> None:
        data = route.fetch().json()
        data["children"][0].update(age_years=3, mode="explorer")
        child.update(data["children"][0])
        data["parent_pin_status"] = {"console_lock_enabled": False}
        route.fulfill(json=data)

    def change_mode(route: Route) -> None:
        child.update(mode=route.request.post_data_json["mode"])
        route.fulfill(json=child)

    page.route("**/api/bootstrap", toddler_profile, times=1)
    page.route("**/api/parent/profile/*", change_mode, times=2)
    page.reload()
    page.get_by_role("button", name="进入朵朵乐园").click()
    math = page.get_by_role("button", name="数学", exact=True)
    math.click()
    expand = page.get_by_role("button", name="和大人一起玩进阶游戏")
    expand.click()
    advanced = page.get_by_text("数学闯关屋", exact=True)
    expect(advanced).to_be_visible()
    for mode in ("亲子陪玩", "自主探索"):
        page.get_by_role("button", name="家长切换").click()
        page.get_by_role("button", name="确认切换").click()
        expect(page.get_by_role("button", name=f"{mode} · 家长切换")).to_be_visible()
    expect(math).to_have_attribute("aria-pressed", "true")
    expect(expand).to_be_visible()
    expect(advanced).not_to_be_visible()
    assert page.evaluate("history.state.hubExpanded") is False


def check_hub_journeys(page: Page) -> None:
    _check_narration_pause(page)

    # 3. Companion studios smoke: 故事窝 / 小脚印 / 家庭时光 / 周末亲子
    studio_checks = (
        ("睡前哄睡", "返回分科工坊"),
        ("成长时间轴", "工坊"),
        ("亲子打卡", "工坊"),
        ("零屏出游", "返回"),
    )
    stories = page.get_by_role("button", name="读和画", exact=True)
    for studio_title, back_label in studio_checks:
        if studio_title == "睡前哄睡":
            stories.click()
            expect(page.get_by_text("有声单词墙", exact=True)).not_to_be_visible()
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
        if studio_title == "睡前哄睡":
            expect(stories).to_have_attribute("aria-pressed", "true")
            page.get_by_role("button", name="全部", exact=True).click()
        expect(page.get_by_text("家庭时光陪伴与小脚印成长册")).to_be_visible(timeout=10_000)

        assert page.evaluate("history.state.depth") == hub_depth
        assert page.evaluate("window.scrollY") == 0


def check_vocab_rewards(page: Page) -> None:
    page.get_by_role("button", name="英语", exact=True).click()
    page.get_by_text("有声单词墙", exact=True).click()
    page.get_by_role("button", name="听发音 red", exact=True).wait_for()
    # Keep the checks independent of microphone permissions and real speech services.
    page.evaluate("""() => {
        Object.defineProperty(window, "MediaRecorder", {value: undefined, configurable: true});
        const original = window.fetch;
        window.vocabWrites = [];
        window.fetch = (url, options) => {
            if (url === "/api/speech/tts") {
                const {text} = JSON.parse(options.body);
                if (text.startsWith("Find: ")) window.findWord = text.slice(6, -1);
                return Promise.resolve(new Response(null, {status: 204}));
            }
            if (url.endsWith("/lab/record") || url.endsWith("/stars/award")) {
                window.vocabWrites.push(url);
                return Promise.reject(new Error("offline"));
            }
            return original(url, options);
        };
    }""")
    page.get_by_role("button", name="颜色", exact=True).click()
    page.get_by_role("button", name="跟读", exact=True).click()
    original_size = page.viewport_size
    page.set_viewport_size({"width": 320, "height": 568})
    self_read = page.get_by_role("button", name="我读出来啦")
    expect(self_read).to_be_in_viewport(ratio=1)
    self_read.click()
    page.get_by_role("button", name="下一张看图说").click()
    for _ in range(4):
        page.get_by_role("button", name="先跳过").click()
    expect(page.get_by_text("跟读了 1 张，跳过了 4 张")).to_be_visible()
    replay = page.get_by_role("button", name="再听 ")
    assert len(set(replay.locator('[lang="en"]').all_text_contents())) == 5
    page.get_by_role("button", name="再练跳过的 4 张").click()
    progress = page.get_by_role("progressbar", name="本组图卡")
    expect(progress).to_have_attribute("aria-valuemax", "4")
    expect(progress).to_have_attribute("aria-valuenow", "1")
    assert page.evaluate("window.vocabWrites") == []

    if original_size:
        page.set_viewport_size(original_size)
    page.get_by_role("button", name="听音找卡").click()
    page.wait_for_function("!!window.findWord")
    target = page.evaluate("window.findWord")
    page.locator(f'button[aria-label^="图画选项"] img[src*="/color_{target}."]').click()
    expect(page.get_by_text("测验进度暂时没同步", exact=False)).to_be_visible()
    writes = page.evaluate("window.vocabWrites")
    assert len(writes) == 1 and writes[0].endswith("/lab/record"), writes

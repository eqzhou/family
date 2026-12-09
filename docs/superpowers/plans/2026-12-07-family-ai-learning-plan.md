# Family AI 启蒙伴学系统 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 `family` 单仓中构建一套支持 6 岁姐姐（15 分钟可视化语音闯关）与 3.5 岁弟弟（父母手机实景导演 + A4 打印卡）共用零基础（L0→L3）数学、英语与 AI 素养螺旋课程的多智能体全栈工作台。

**Architecture:** 采用两层单向依赖架构：`qinzi-hub-internal-platform`（`qinzi_hub` Python 包）提供 OpenAI 多槽位网关、不可变预算熔断、SQLite 学情仓储与儿童安全护栏；`play-together-early-learning` 包含纯代码确定性数学/英语课程引擎、四大专职智能体编排、FastAPI 服务以及 React + TypeScript + Tailwind CSS 三视图护眼前端。

**Tech Stack:** Python 3.12+ (`uv` workspace, FastAPI, Pydantic v2, OpenAI SDK, SQLite3, Pytest, Ruff) + TypeScript 5 / React 19 / Vite / Tailwind CSS (`pnpm`, Vitest).

**Spec:** `docs/superpowers/specs/2026-12-07-family-ai-learning-design.md`

## Global Constraints

- 源码单文件控制在 `≤ 350` 行（硬上限 `600` 行），核心纯业务计算与外部 I/O 严格分离。
- 严禁读取、打印或将真实 `.env` 密钥写入代码、日志或前端响应；仅通过脱敏摘要展示槽位状态。
- 儿童端全程免打字、英语环节儿童界面不展示中文翻译，姐姐端单日/单次累计满 `900` 秒（15 分钟）强制进入休息锁屏（默认家长码 `1234`）。
- 数学题面数字与 `VisualSpec` 渲染元素个数必须 100% 确定性一致，严禁由 LLM 心算判题或用生图渲染计数元素。
- 前两次答错时，`ChildSafetyGuard` 必须拦截提示语中任何直接泄露标准答案的词元。

## Review Focus

1. **零已学词汇冷启动（Cold Start）**：新档案 `known_words` 为空时，`i+1` 选词器不能除以零或返回空列表，必须平滑回退至 `E0` 首批 3–4 个种子词。
2. **中转站 API 兼容性差异**：部分 `OPENAI_BASE_URL` 兼容网关不支持 `audio.speech` 或 `beta.chat.completions.parse`，`OpenAIAdapter` 必须捕获 `APIStatusError/BadRequestError` 自动回退至 JSON 模式或返回 `None` 交由前端浏览器语音兜底。
3. **答案剧透边界误伤与漏网**：如标准答案是 `2`，提示语说“再数 2 下”或答案是 `13` 而提示语含 `"13"`，防剧透函数需按独立数字/目标词边界精准匹配并回退到安全的苏格拉底脚手架话术。
4. **跨日时长与加时重置**：隔天打开系统时，`SessionStats` 按本地自然日 `YYYY-MM-DD` 独立累计，前一日的 15 分钟锁屏不能阻塞次日学习。
5. **iPad 局域网 HTTP 无麦克风权限**：非 `localhost` HTTP 下 `navigator.mediaDevices` 为 `undefined` 时，跟读与魔法画笔视图必须展示无麦克风可点击词块/家长确认通道，不可抛异常白屏。

---

### Task 1: 单仓工程配置与 `qinzi_hub` 领域模型、密钥槽位及预算护栏

**Files:**
- Create: `.gitignore`
- Create: `.env.example`
- Create: `pyproject.toml`
- Create: `qinzi-hub-internal-platform/pyproject.toml`
- Create: `qinzi-hub-internal-platform/src/qinzi_hub/__init__.py`
- Create: `qinzi-hub-internal-platform/src/qinzi_hub/domain/models.py`
- Create: `qinzi-hub-internal-platform/src/qinzi_hub/gateway/env_slots.py`
- Create: `qinzi-hub-internal-platform/src/qinzi_hub/safety/guardrails.py`
- Create: `qinzi-hub-internal-platform/tests/test_guardrails_and_slots.py`

**Interfaces:**
- Produces:
  - `ChildProfile`, `MasteryRecord`, `LearningAttempt`, `SessionStats`, `ParentReport`, `CostRecord`, `CostTracker`, `BudgetSummary` in `qinzi_hub.domain.models`
  - `load_key_slots(env_path: Path | None = None) -> list[KeySlot]` (masked summary via `KeySlot.masked_summary()`)
  - `sanitize_tutor_hint(hint_text: str, forbidden_tokens: set[str], attempt_number: int, fallback_hint: str) -> str`
  - `evaluate_time_gate(elapsed_seconds: int, limit_seconds: int = 900, bonus_seconds: int = 0) -> TimeGateState`

- [x] **Step 1: 初始化 `uv` workspace 与基础配置文件，编写护栏与槽位解析失败用例**
- [x] **Step 2: 运行 `uv run pytest qinzi-hub-internal-platform/tests/test_guardrails_and_slots.py -v` 验证失败**
- [x] **Step 3: 实现 `models.py`、`env_slots.py` 与 `guardrails.py`（覆盖防答案泄露正则词边界、15分钟锁屏计算、`.env` 1..4 槽位加载与脱敏）**
- [x] **Step 4: 运行 `uv run pytest qinzi-hub-internal-platform/tests/test_guardrails_and_slots.py -v` 验证通过**

---

### Task 2: `LLMGateway`（OpenAI 多槽位故障转移 + 预算熔断）与 `SQLiteLearnerRepository`

**Files:**
- Create: `qinzi-hub-internal-platform/src/qinzi_hub/gateway/llm_gateway.py`
- Create: `qinzi-hub-internal-platform/src/qinzi_hub/repository/sqlite_repo.py`
- Create: `qinzi-hub-internal-platform/tests/test_gateway_and_repo.py`

**Interfaces:**
- Consumes: `qinzi_hub.domain.models`, `qinzi_hub.gateway.env_slots`
- Produces:
  - `LLMGateway` Protocol, `OpenAIAdapter`, `DeterministicMockAdapter`
  - `LearnerRepository` Protocol, `SQLiteLearnerRepository(db_path: Path)` (auto-seeds `sister` 6yo `explorer` & `brother` 3.5yo `director`, persists mastery, daily elapsed time, parent PIN `1234`, stickers & daily reports)

- [x] **Step 1: 编写 `test_gateway_and_repo.py`（测试多槽位 429 自动故障转移、超出 `daily_budget_usd` 熔断降级、跨自然日时长清零、连续 3 对升阶 / 2 错标记复习）**
- [x] **Step 2: 运行 pytest 确认红灯**
- [x] **Step 3: 实现 `llm_gateway.py` 与 `sqlite_repo.py`**
- [x] **Step 4: 运行 `uv run pytest qinzi-hub-internal-platform/tests -v` 全部绿灯**

---

### Task 3: 确定性零基础数学引擎（`M0–M3`）与英语启蒙引擎（`E0–E3`）

**Files:**
- Create: `play-together-early-learning/backend/pyproject.toml`
- Create: `play-together-early-learning/backend/src/early_learning/__init__.py`
- Create: `play-together-early-learning/backend/src/early_learning/curriculum/catalog.py`
- Create: `play-together-early-learning/backend/src/early_learning/math_engine/models.py`
- Create: `play-together-early-learning/backend/src/early_learning/math_engine/generator.py`
- Create: `play-together-early-learning/backend/src/early_learning/english_engine/generator.py`
- Create: `play-together-early-learning/backend/tests/test_engines.py`

**Interfaces:**
- Produces:
  - `build_problem(skill_id: str, difficulty: int = 1, seed: int | None = None) -> MathProblem`
  - `grade_math(problem: MathProblem, raw_answer: str | int) -> GradeOutcome`
  - `build_buggy_robot_case(skill_id: str, seed: int | None = None) -> BuggyRobotProblem`
  - `select_i_plus_one_words(known_word_ids: set[str], stage: str, count: int = 5) -> WordSelection`
  - `build_english_activity(kind: str, words: WordSelection, child_name: str, seed: int | None = None) -> EnglishActivity`
  - `build_director_cards(known_word_ids: set[str], math_stage: str, seed: int | None = None) -> list[DirectorCard]`

- [x] **Step 1: 编写 `test_engines.py`（遍历全部 `M0–M3` 技能验证 `visual_spec` 元素数量恒等于题面数字、验证零已学词冷启动 `select_i_plus_one_words` 不报错、验证迷糊机器人错步索引有效）**
- [x] **Step 2: 运行 pytest 确认红灯**
- [x] **Step 3: 实现课程目录 `catalog.py`、数学引擎 `math_engine/` 与英语引擎 `english_engine/`**
- [x] **Step 4: 运行 `uv run pytest play-together-early-learning/backend/tests/test_engines.py -v` 验证绿灯**

---

### Task 4: 四大专职智能体、学习会话编排器与 FastAPI 后端服务

**Files:**
- Create: `play-together-early-learning/backend/src/early_learning/agents/tutor_agents.py`
- Create: `play-together-early-learning/backend/src/early_learning/orchestrator/session.py`
- Create: `play-together-early-learning/backend/src/early_learning/api/app.py`
- Create: `play-together-early-learning/backend/tests/test_orchestrator_api.py`

**Interfaces:**
- Consumes: `qinzi_hub.*`, `early_learning.math_engine.*`, `early_learning.english_engine.*`
- Produces:
  - `LearningSessionOrchestrator`
  - FastAPI `create_app(db_path: Path | None = None, gateway: LLMGateway | None = None) -> FastAPI` with endpoints:
    - `GET /api/bootstrap` (profiles, time-gate status, budget masked summary)
    - `POST /api/sessions/start` (`{child_id}`)
    - `POST /api/sessions/{session_id}/submit` (`{step_id, answer, attempt_number}`)
    - `POST /api/sessions/{session_id}/heartbeat` (`{child_id, delta_seconds}`)
    - `POST /api/magic-canvas` (`{child_id, number_word, color_word, noun_word, prep_phrase}`)
    - `POST /api/speech/tts` & `POST /api/speech/stt`
    - `GET /api/parent/dashboard` & `POST /api/parent/unlock` & `PUT /api/parent/profile/{child_id}`
    - `GET /api/printable/{child_id}`

- [x] **Step 1: 编写 `test_orchestrator_api.py`（覆盖姐姐 4 步关卡全流程、答错第 1/2 次防剧透苏格拉底提示、第 3 次完整解析、15 分钟锁屏与 PIN `1234` 加时、弟弟实景卡打卡、父母战报与 A4 打印数据生成）**
- [x] **Step 2: 运行 pytest 确认红灯**
- [x] **Step 3: 实现四大智能体（含无 Key/超预算确定性优雅回退）、编排器与 FastAPI 应用**
- [x] **Step 4: 运行 `uv run pytest` 与 `uv run ruff check` 验证后端全绿且零 lint 错误**

---

### Task 5: React + TypeScript 护眼三视图前端与一键启动脚本

**Files:**
- Create: `play-together-early-learning/web/package.json` (+ Vite/TS/Tailwind 配置)
- Create: `play-together-early-learning/web/src/types/api.ts`
- Create: `play-together-early-learning/web/src/services/apiClient.ts`
- Create: `play-together-early-learning/web/src/speech/speechBridge.ts`
- Create: `play-together-early-learning/web/src/visualizers/SvgIcons.tsx`
- Create: `play-together-early-learning/web/src/visualizers/MathPlayground.tsx`
- Create: `play-together-early-learning/web/src/visualizers/EnglishPlayground.tsx`
- Create: `play-together-early-learning/web/src/views/SisterExplorerView.tsx`
- Create: `play-together-early-learning/web/src/views/BrotherDirectorView.tsx`
- Create: `play-together-early-learning/web/src/views/ParentConsoleView.tsx`
- Create: `play-together-early-learning/web/src/views/PrintableWorksheet.tsx`
- Create: `play-together-early-learning/web/src/App.tsx`
- Create: `scripts/start_learning_hub.sh`

- [x] **Step 1: 初始化 `play-together-early-learning/web` 依赖（React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons）**
- [x] **Step 2: 实现类型安全 API 客户端、双模语音桥接器（OpenAI TTS/STT + 浏览器 Web Speech 零故障回退 + 无麦克风词块通道）及 SVG 图形组件**
- [x] **Step 3: 实现四大视图（角色门厅、姐姐 15 分钟探险台+休息锁屏、弟弟父母实景导演台、父母副驾驶控制台+A4 打印工作纸）**
- [x] **Step 4: 运行 `pnpm tsc --noEmit` 与 `pnpm build`，验证静态资源由 FastAPI 统一托管，并通过端到端脚本实测全部核心路由与文件行数约束**

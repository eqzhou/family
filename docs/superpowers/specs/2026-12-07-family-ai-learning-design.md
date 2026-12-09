# Family AI 启蒙伴学系统设计规格（数学 + 英语 + AI 素养）

- **日期**：2026-12-07
- **归属仓库**：`family/` 单仓（底座落于 `qinzi-hub-internal-platform/`，应用落于 `play-together-early-learning/`，绘本协议可复用于 `story-nest-bedtime-tales/`）
- **目标用户**：家庭内部两名儿童及父母
  - **姐姐（6 岁）**：当前零基础起步，处于幼小衔接与逻辑思维萌芽期
  - **弟弟（3.5 岁）**：当前处于感官运动与语言爆发期；1.5–2 年后将无缝复用同一套零基础至进阶课程体系

---

## 1. 设计初衷与核心原则（Intent & Why）

在 AI 普及时代，3–7 岁儿童的核心风险是过早“认知卸载（要答案）”与“被动刷屏成瘾”，核心护城河是**算理与语言底层心智模型、提出与验证问题的批判性思维、以及真实世界的亲子互动**。

本系统利用家庭自有的 OpenAI API Key 构建多智能体协作学习台，核心设计哲学：
1. **代码守算理底线，AI 做情境启发**：一切数学计算、图形元素计数、答案判别由 100% 确定性纯代码完成；OpenAI 智能体只负责生活故事包装、苏格拉底式错因启发、个性化双语绘本编剧与父母学情副驾驶。
2. **同一套零基础（L0）螺旋课程，两套分龄交互模式**：因为姐姐当前从零基础起步、且弟弟未来也要接续使用，课程知识图谱统一从 **L0（完全零基础）** 构建，但前端按年龄绑定不同交互模式——姐姐用**可视化语音闯关模式（限时 15 分钟护眼）**，3.5 岁弟弟当下用**父母手持“实景游戏导演模式”（弟弟零盯屏）**，待弟弟满 5 岁后直接将档案切换为闯关模式即可复用全套进阶关卡。
3. **把 AI 素养变成数学与英语里的内置玩法**：不讲枯燥概念，用数学里的**“给迷糊机器人挑错（破除盲从）”**和英语里的**“用英文短语指挥 AI 画贴纸（结构化表达与编排）”**让孩子在实战中驾驭 AI。

---

## 2. 目标、非目标与反目标（Goals, Non-Goals & Anti-Goals）

### 2.1 核心目标（Goals）
- **G1 零基础双学科闭环**：内置从 0 起步的数学（`M0–M3`）与英语（`E0–E3`）知识图谱，无需打字识字即可靠图形拖拽、点选与语音交互完成学习。
- **G2 姐弟独立档案与跨年复用**：预置姐弟独立 `ChildProfile`，记录各自掌握度矩阵与错题记忆；弟弟在 `director` 模式下积累的 `M0/E0` 基础词与数感记录，后续升入 `explorer` 模式时自动继承。
- **G3 护眼防沉迷硬门禁**：儿童端不设无限信息流；姐姐端每次累计满 **15 分钟** 自动触发卡通休息锁屏（仅家长 4 位 PIN 码可解锁或加时 5 分钟）。
- **G4 父母 30 秒副驾驶 + A4 纸质延伸**：每次学习结束后生成 3 条“晚饭餐桌/路上顺口聊”实景巩固建议，并支持浏览器一键排版打印（`@media print`）A4 巩固练习纸。
- **G5 稳健经济的 OpenAI 接入**：支持 `.env` 标准单 Key 或 `OPENAI_API_KEY_1..4` 多槽位轮询/故障转移，内置模型分级路由、单日预算熔断与浏览器原生语音离线降级，确保网络抖动或语音接口受限时学习不中断。

### 2.2 首期不做（Non-Goals）
- 不做公网多租户账号注册、支付计费或社交排行榜（仅本机或家庭局域网运行，iPad/电脑/手机浏览器直接访问）。
- 首期不做小学二年级以上复杂多位数竖式、抽象语法填空题或无边界自由 AI 聊天窗口。
- 首期不采用高成本的 OpenAI Realtime WebSocket 全双工长连接音频流，采用“按住说话录音识别 + 结构化推理 + TTS 朗读”的稳健回合制交互。

### 2.3 失败红线（Anti-Goals：即便功能跑通也算设计失败）
- **A1** 变成“小孩闭着眼乱点四个选项试出对勾”的刷题机。
- **A2** 让 3.5 岁弟弟自己捧着平板点屏幕做题。
- **A3** 出现数学题面数字与画面图案数量不符（严禁用图像生成模型渲染数学计数题）。
- **A4** 孩子答错第 1 次，AI 就直接说出最终答案。

---

## 3. 候选方案对比与选定结论（Approaches）

| 维度 | 方案 A：双端自适应 Web 工作台 + 可选打印（已选定） | 方案 B：纯纸质打印工坊 + 音频播客 | 方案 C：全实时语音智能体对讲机 |
| :--- | :--- | :--- | :--- |
| **核心交互** | iPad/电脑跑姐姐 15 分钟 SVG 可视化+语音闯关；爸妈手机跑弟弟客厅实景导演；支持一键打印 A4 纸 | 孩子完全不碰屏，每日生成 PDF 打印做题 + 听 MP3，父母拍照批改 | 全程类电话语音与智能体自由对话 |
| **数学效果** | **极佳**（动态十格阵、数的分合拖拽、凑十过程直观可见） | 良好（练握笔，但答错时无当场动态启发） | **弱**（缺乏空间与图形算理支撑） |
| **英语效果** | **极佳**（画面声音直连、点读微绘本、按住开口跟读） | 仅输入无实时开口反馈 | 强（但零基础儿童纯听无图易挫败） |
| **API 成本与硬件** | 零额外硬件（不强求打印机），API 日均成本约 `$0.05–$0.30` | 强依赖家用打印机与耗材 | Realtime 音频 Token 成本高 10–20 倍 |

**选定决策**：采用 **方案 A**，并将“浏览器原生 `@media print` 一键打印 A4 涂色点数/字母卡”作为内置轻量附加能力。

---

## 4. 零基础螺旋课程图谱设计（L0 → L3）

系统内置结构化静态课程定义（JSON/Python 数据表），智能体只在此图谱约束内动态生成情境与话术：

### 4.1 数学思维图谱（`M0` → `M3`）
| 阶段 | 适用对象 | 核心算理技能节点 | 确定性可视化组件（纯代码 SVG） |
| :--- | :--- | :--- | :--- |
| **M0 感官数感** | 3.5岁实景主力 / 6岁首日热身 | `count_1_5`（1–5 一一对应点数）、`subitize_5`（五格阵一眼识数）、`compare_size_amount`（比大小/多少）、`pattern_ab`（ABAB/AABB 颜色形状找规律） | 五格阵、大小对比实物图标、规律火车格 |
| **M1 分合与十以内算理** | 6岁零基础核心起点 | `count_6_10`、`bonds_5`（5 的分合）、`bonds_10`（凑 10 好朋友）、`add_sub_within_10`（合起来与拿走） | 交互式十格阵（Ten-Frame）、数字分合树（Number Bond） |
| **M2 十进位与凑十破十** | 6岁幼小衔接核心关 | `place_value_20`（1 捆十根 + 几根单根）、`make_ten_add`（凑十法加法，如 `8+5` 移 2 凑 10）、`break_ten_sub`（破十法减法）、`balance_logic`（天平代换推理） | 双十格阵拖拽块、成捆小棒、等臂天平 |
| **M3 生活建模与 AI 挑错** | 6岁进阶巩固 | `word_problem_1step`（排队/分果子/上下车生活建模）、`buggy_robot_audit`（**AI 素养关卡**：找出迷糊机器人算错的那一步） | 数轴跳格、机器人分步草稿板（点击错步或语音挑错） |

### 4.2 英语启蒙图谱（`E0` → `E3`，全程“声音+图像/动作”直连，儿童界面不显示中文翻译）
| 阶段 | 适用对象 | 核心语言与 AI 协同节点 | 互动形式 |
| :--- | :--- | :--- | :--- |
| **E0 声音实物与 TPR** | 3.5岁主力 / 6岁零基础起点 | 60 个核心基础词：颜色(8)、数字(1–10)、常见动物(12)、家庭与身体部位(10)、水果食物(10)、全身动作词(10: `jump, clap, run, stop, touch, find, sit, spin, sleep, eat`) | **弟弟**：父母手机播报客厅寻宝与动作口令；**姐姐**：听音拍图、语音指令小游戏 |
| **E1 字母音与基础句型** | 6岁零基础第2步 | `phonics_initial_a_z`（26 个字母自然拼读首音，如 `/b/ bear`）、高频表达句架（*"I see a..."*, *"It is a [color] [noun]"*, *"I like..."*） | 首音听辨卡片、看图按住麦克风跟读闯关 |
| **E2 CVC 拼读与 i+1 微绘本** | 6岁零基础第3步 | `cvc_blending`（`a/e/i/o/u` 短元音三字母滑块拼读，如 `c-a-t`）、`micro_storybook`（**80% 已学词 + 20% 新词** 生成 4 页专属有声绘本，每页 ≤ 8 词） | 字母滑块拼读器、逐词高亮有声点读绘本 |
| **E3 英语魔法画笔（AI 创作）** | 6岁综合运用与奖励关 | `magic_canvas_prompting`（**AI 素养关卡**：组合已学的 `数字 + 颜色 + 动物 + 方位` 英文短语下达清晰语音指令，驱动 AI 生成专属贴纸） | 语音词块提示器 + AI 贴纸/动态徽章图鉴册 |

---

## 5. 系统模块划分、窄接口契约与接缝（Modules, Interfaces & Seams）

严格遵循单向依赖（`web -> api -> orchestrator/engines -> qinzi_hub`）、纯逻辑与外部 I/O 分离，单文件控制在 **≤ 350 行**。

### 5.1 目录结构规划
```text
family/
├── .env.example                          # 环境变量模板（绝不含真实密钥）
├── .gitignore                            # 忽略 .env, data/*.db, node_modules, .venv 等
├── pyproject.toml                        # uv workspace 根配置（Python >= 3.12）
├── docs/superpowers/specs/               # 设计规格与实施计划文档
├── qinzi-hub-internal-platform/          # 【Python 包: qinzi_hub】共享底座
│   ├── pyproject.toml
│   ├── src/qinzi_hub/
│   │   ├── domain/models.py              # 跨项目共享强类型契约（ChildProfile, CostRecord 等）
│   │   ├── gateway/                      # Module 1: LLMGateway 接口、OpenAIAdapter、MockAdapter、CostTracker
│   │   ├── repository/                   # Module 2: LearnerRepository 接口、SQLite 与内存适配器
│   │   └── safety/guardrails.py          # Module 3: 纯函数儿童安全过滤、防剧透答案门禁、15分钟时长门禁
│   └── tests/
└── play-together-early-learning/         # 【核心应用】早教与幼小数学/英语/AI 启蒙台
    ├── backend/                          # 【Python 包: early_learning】FastAPI + 课程引擎 + 多智能体
    │   ├── pyproject.toml
    │   ├── src/early_learning/
    │   │   ├── curriculum/               # 静态零基础课程图谱数据（M0-M3, E0-E3）
    │   │   ├── math_engine/              # Module 4: 100% 确定性数学出题、SVG VisualSpec 生成、验算与错因诊断
    │   │   ├── english_engine/           # Module 5: i+1 选词器、Phonics 练习与 TPR 脚本构造器
    │   │   ├── agents/                   # Module 6 内部专职智能体（Planner, MathCoach, EnglishBuddy, ParentCopilot）
    │   │   ├── orchestrator/session.py   # Module 6 对外窄门面：LearningSessionOrchestrator
    │   │   └── api/app.py                # FastAPI 极薄胶水层与本地静态/音频流路由
    │   └── tests/
    └── web/                              # 【前端】React + TypeScript + Vite + Tailwind CSS
        ├── package.json
        └── src/
            ├── views/                    # HomeGate, SisterExplorerView, BrotherDirectorView, ParentConsoleView
            ├── visualizers/              # 纯 SVG 交互组件：TenFrame, NumberBond, BalanceScale, StoryReader
            └── speech/                   # 音频播放录制封装（后端 OpenAI TTS/STT 优先，浏览器 Web Speech 自动兜底）
```

### 5.2 核心深模块接口契约（Interfaces & Invariants）

#### Module 1：`LLMGateway`（位于 `qinzi_hub.gateway`）
- **职责**：屏蔽 OpenAI SDK 细节、多 Key 切换、模型分级路由、重试与费用账本。
- **窄接口**：
  - `complete_structured(tier: Literal["fast", "reasoning"], system_prompt: str, user_prompt: str, response_model: type[T]) -> GatewayResult[T]`
  - `speak(text: str, voice: str = "coral", speed: float = 0.9) -> bytes | None`
  - `transcribe(audio_bytes: bytes, filename: str, language_hint: str | None) -> str | None`
  - `generate_sticker_image(safe_english_prompt: str) -> str | None`（返回本地缓存相对路径或 `None`）
  - `get_budget_status() -> BudgetSummary`
- **关键不变量与降级策略**：
  1. **密钥加载优先级**：读取当前仓库 `.env`（或 `OPENAI_ENV_PATH`），优先识别激活的 `OPENAI_API_KEY` + `OPENAI_BASE_URL`；若同时存在 `OPENAI_API_KEY_1..4`，当主槽位遇到 `429 RateLimit` 或认证/配额失败时自动故障转移到下一可用槽位；日志仅输出槽位号与脱敏后 4 位。
  2. **预算硬熔断**：`CostTracker`（不可变值对象）累计当日消耗超过 `DAILY_BUDGET_USD`（默认 `$1.50`）时，自动停用生图与高阶模型，文本降级至确定性本地话术模板，语音降级返回 `None` 交由前端 `speechSynthesis` 朗读，**绝不抛未捕获异常中断孩子闯关**。
  3. **模型分级路由**：默认 `fast` 走 `gpt-4.1-mini`（可由环境变量 `OPENAI_FAST_MODEL` 覆盖，兼容 `gpt-4o-mini` 等中转站常用模型名），`reasoning` 走 `gpt-4.1`（可覆盖）。

#### Module 2：`MathEngine`（位于 `early_learning.math_engine`，零网络 I/O）
- **职责**：纯代码生成数学题面结构、精确图形描述、唯一标准答案及错因诊断。
- **窄接口**：
  - `build_problem(skill_id: str, difficulty: Literal[1, 2, 3], rng_seed: int | None = None) -> MathProblem`
  - `grade(problem: MathProblem, raw_answer: str | int) -> GradeOutcome`
  - `build_buggy_robot_case(skill_id: str, rng_seed: int | None = None) -> BuggyRobotProblem`
- **关键不变量**：
  - `MathProblem.visual_spec` 中的实体数组长度必须严格等于题面操作数（由单元测试做属性级校验）。
  - 避免纯四选一蒙题：答案提交优先采用**十格阵实操结果、数字键盘输入（0–20 大按钮）或语音报数**；仅图形规律题使用非平凡选项。

#### Module 3：`ChildSafetyGuard`（位于 `qinzi_hub.safety`，纯函数）
- **窄接口**：
  - `sanitize_tutor_hint(hint_text: str, forbidden_answer_tokens: set[str], attempt_number: int) -> str`
  - `evaluate_time_gate(elapsed_seconds: int, limit_seconds: int = 900, bonus_seconds: int = 0) -> TimeGateState`
- **关键不变量**：
  - 在第 1、2 次尝试失败时，若 `MathCoachAgent` 生成的提示语中不小心直接包含了标准答案（如答案是 `13`，提示语出现了 `"13"`），`sanitize_tutor_hint` 立即拦截并替换为预设苏格拉底脚手架提示；只有连续第 3 次仍未解出时，才允许进入“完整拆解演示模式”并标记该题需次日复现。

#### Module 4：`LearningSessionOrchestrator`（位于 `early_learning.orchestrator`）
- **职责**：串联单次 15 分钟微课程节奏與四大智能体调用。
- **姐姐端（Explorer）标准 15 分钟每日关卡编排（共 4 小节，防止疲劳）**：
  1. **数学热身与核心算理闯关（5 分钟，3–4 题）**：`MathEngine` 出题 → `MathCoachAgent` 结合姐姐偏好主题（如小兔子/星空/烘焙）生成语音题干与分阶启发。
  2. **AI 素养·抓虫小侦探（2 分钟，1 题）**：迷糊机器人展示错误算式步骤，姐姐指出哪一步错了。
  3. **英语声音词卡 / 自然拼读（4 分钟）**：`EnglishCurriculumEngine` 按 `80% 复习 + 20% 新词` 选词，听音辨图 + 按住跟读（宽容评分：只要识别出核心关键词即给三星正向反馈，保护零基础开口自信）。
  4. **有声微绘本或英语魔法画笔（4 分钟）**：`EnglishBuddyAgent` 生成 4 页专属小绘本点读，或让姐姐用英文词块语音生成今日奖励贴纸，完成后自动生成 `ParentReport`。
- **弟弟端（Director）标准 10 分钟亲子实景编排（共 3 个客厅互动小游戏）**：
  1. **TPR 全身英语律动（3 分钟）**：播报 3 组带节奏音效的动作英语口令。
  2. **客厅实物寻宝数数（4 分钟）**：如“请弟弟去拿 2 个圆形的东西 + 1 个黄色的东西”。
  3. **规律或大小配对小游戏（3 分钟）**：用家里的勺子/积木摆 ABAB 规律，爸妈点“完成/需再练”即可记录学情。

---

## 6. 留给实现阶段的工程细节（Left to the Builder）

以下细节无需额外打扰用户，由开发阶段按最佳实践直接落地：
- **默认儿童档案初始化**：首次启动若数据库为空，自动创建“姐姐（6岁，`explorer` 模式，初始 `M0/E0` 待测速定级，兴趣标签可在家长端随时改）”与“弟弟（3.5岁，`director` 模式，初始 `M0/E0`）”；默认家长端 PIN 码为 `1234`（可在家长端修改）。
- **零基础首日软着陆**：姐姐第 1 次进入时自动从最简单的 `M0`（5格阵识数）和 `E0`（3 个颜色/动物词）开始，答对即丝滑上探至 `M1`，确保第 1 天 100% 建立“我能学会”的自信心。
- **技术版本与启动方式**：后端使用 `uv` + `FastAPI` + `Pydantic v2` + `openai` 官方异步 SDK + `sqlite3`；前端使用 `pnpm` + `Vite` + `React` + `TypeScript` + `Tailwind CSS`；提供一键启动脚本同时拉起前后端并显示本机及局域网访问地址（方便家里 iPad 直接扫码或输入局域网 IP 打开）。
- **浏览器麦克风权限兼容**：局域网 HTTP 访问 iPad Safari 时若受安全上下文限制无法直接调录音，前端自动提供：① 本机 `localhost` 完整录音、② 局域网自签名 HTTPS 可选启动参数、③ 界面同步保留“家长代点跟读完成 / 词块点击拼装”无麦克风顺畅通关路径，绝不因浏览器权限卡死流程。

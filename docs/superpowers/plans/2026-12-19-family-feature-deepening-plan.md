# Family 全模块功能加厚总规划（4 波 / 8 切片）

> **目标读者**：统筹 Agent 与 `gemini-helium (thought_level: xhigh)` 执行子代理。  
> **规划基线**：`main@90e85c5`（2026-12-19 全仓 17 个功能域代码级深度审核结果）。

**Goal:** 在不破坏现有多租户认证、SQLite 持久化与双语语音体系的前提下，按 4 波 / 8 切片系统性补齐 17 个功能域的“穿帮修复、闭环打通、内容做厚、创作与家庭陪伴升级，以及 `weekend-kids-family-outing` 从 0 到 1 落地”。

**Architecture & Global Constraints:**
1. **单向依赖与单文件体积红线**：`qinzi-hub-internal-platform`（底座） ← 各子项目后端（`early_learning` / `story_nest` / `tiny_steps` / `family_moments` / 新增 `weekend_outing`） ← `play-together-early-learning/web`。**所有新增及修改源码单文件严格控制在 `≤ 350` 行（硬上限 `600` 行）**；触及接近上限的文件（如 `schema.py` 306 行、`useForestTheater.ts` 345 行、`sync_tts_prewarm.py` 349 行）必须先拆出内聚子模块，严禁平铺撑大上帝文件。
2. **SQLite 向后兼容**：所有数据库扩展采用幂等 `CREATE TABLE IF NOT EXISTS` 与 `PRAGMA table_info` 检查后的 `ALTER TABLE ... ADD COLUMN`，严禁破坏已有线上表数据。
3. **私有媒体安全边界**：家庭实拍照片、童言录音、家长晚安录音统一经 `qinzi_hub` 私有媒体存储与认证接口 `/api/media/{media_id}` 读取（按 `user_id` 校验归属、限制 MIME 与字节大小），严禁挂成无鉴权公开静态目录。
4. **验证门禁**：每完成一个切片必须全部通过：`uv run ruff check .`、`TZ=UTC uv run pytest -q`、`pnpm --dir play-together-early-learning/web test`、`pnpm --dir play-together-early-learning/web build`（含 `tsc --noEmit`），并同步补充核心边界单元测试。
5. **不擅自推送与部署**：各切片执行只改动本地工作区并自检通过，由统筹者逐波复核后再决定提交/上线。

---

## Wave 1：修穿帮 + 激活已有能力 + 补齐数据与交互闭环

### Slice W1A — 打印中心重做、护眼豁免、书架与晚安导语治理、头像与星星回显

**Scope & Files:**
- **可打印练习纸专用渲染器与新模板**：
  - Backend: `play-together-early-learning/backend/src/early_learning/orchestrator/printable_and_stickers.py`（可拆 `printable_builder.py` 保体积 ≤350 行）、`backend/src/early_learning/api/learning_routes.py`
  - Frontend: `web/src/views/PrintableWorksheet.tsx`、`web/src/visualizers/PrintableAnswerPage.tsx`、`web/src/services/printableState.ts`、`web/src/styles/print.css`、新增 `web/src/visualizers/printable/{PrintableMathCard.tsx,PrintableEnglishMatch.tsx,PrintableTracingSheet.tsx,PrintableSpatialSheet.tsx}`
  - 变更要点：
    1. `PrintableMathItem` 增加 `print_kind`（`ten_frame` / `bond` / `number_line` / `balance` / `compare_lr` / `coins` / `pattern` / `fair_share` / `count`）与结构化 `visual_payload`（不再压平成两行图标、不再剧透价格/分份答案），支持 `difficulty`（1/2）与专项主题筛选（综合 / 数学 / 英语 / 描红 / 空间时钟）。
    2. 英语练习区改为真正的**左图右词打乱连线**（带编号与圆点连线锚点），答案页标明对应连线答案。
    3. 新增 **0–20 数字 & A–Z 字母描红页**（SVG 虚线空心字 + 笔顺箭头）、**CVC 拼读填首音**、**时钟画指针**（复用 `ClockFaceSvg`）与**镜像对称补画**纸面模板。
    4. 新增 `POST /api/children/{child_id}/printable/complete`（幂等按日/种子发 `+3 ⭐` 并可选将本页涉及的到期技能标记一次已练），前端练习纸顶部提供「纸面练习已完成打卡」按钮。
- **护眼时间锁豁免 & 书架/路由隔离 & 故事窝空转字段激活**：
  - `web/src/App.tsx`、`web/src/routes/studioRegistry.tsx`、`web/src/visualizers/LearningTimeGuard.tsx`：为 `bedtime_nest`、`family_moments`、`growth_album` 增加 `exemptTimeLock: true`，免除白天屏幕限时强制锁屏且不计入看屏耗时扣减。
  - `backend/src/early_learning/api/content_routes.py`、`web/src/views/StorybookStudioView.tsx`、`web/src/visualizers/StorybookShelfGrid.tsx`：书架按「原创绘本 / 晚安连载」双页签隔离，避免无图晚安故事污染原创绘本书架显示“封面待补画”；`GrowthAlbumView.tsx` 点击 `bedtime:*` 条目直达 `bedtime_nest` 并定位到该晚安书。
  - `story-nest-bedtime-tales/backend/src/story_nest/api/routes.py`、`story_nest/generator.py`、`web/src/views/BedtimeNestView.tsx`、`web/src/services/bedtimeAudio.ts`：透传 `language_mode`；开播先轻读 `wind_down_intro_zh`、页间停顿 1.5s、末页朗读 `goodnight_outro_zh`；定时归零改为人声与环境音柔和渐弱（不再硬切断）。
- **头像渲染、跨视图星星回显、心愿排序、成长册与周报修正**：
  - `qinzi_hub/domain/stars.py`：`pick_next_wish` 优先返回“已攒够可兑现”心愿（附 `ready_to_redeem: bool`），无已达标心愿时再找下一个未达标心愿。
  - `web/src/views/HomeLandingView.tsx`、`ChildSubjectHub.tsx`、`ParentChildCard.tsx`、`AddChildCard.tsx`：真正渲染 `child.avatar_emoji`（新建孩子也支持选头像）。
  - `web/src/views/BrotherDirectorView.tsx`、`StorybookStudioView.tsx`、`BedtimeNestView.tsx`：接入 `starSummary` 与即时 `+⭐` 庆祝提示。
  - `tiny-steps-growth-album/backend/src/tiny_steps/service.py`、`routes.py`：补全 M3（`reverse_story`/`fair_share`）、`toddler_en_chant`、`illustrated_storybook` 等技能中文名，统一顶部计数与列表口径；独立 SQL 查询历史 `wish_redeem`（不受最近 40 条全部星事件截断）。
  - `web/src/visualizers/WeeklyGrowthCard.tsx`：增加专用打印预览 Portal（参考 `StorybookPrintPreview.tsx`），避免打印整页家长台。
  - `qinzi_hub/repository/learner_history.py` & `early_learning/orchestrator/dashboard_builder.py`：同日先后完成数学与英语任务时融合当日 `parent_reports` 战报内容，不再后覆前。

---

### Slice W1B — 数学/空间/宝宝/英语教学穿帮修复、死代码激活与全域复习闭环

**Scope & Files:**
- **英语闯关死代码激活 & 单词墙复习闭环**：
  - `backend/src/early_learning/orchestrator/track_builder.py`、`english_engine/generator.py`、`orchestrator/step_grading.py`、`web/src/visualizers/EnglishPlayground.tsx`：
    1. 修复 E2/E3 听音选图同组 3 图循环：干扰项从同阶段全局 `CORE_VOCAB` 中按不同 `icon_key` 抽取。
    2. 为 E1/E2/E3 英语闯关激活已实现的 `micro_story`（作为第 4/末关双语微绘本共读，保留流畅翻页点读）。
    3. 升级 `cvc_blend`：不再直接把字母排好点按钮即过关，改为“缺首音/缺元音选择或打乱字母拼回”真拼读检验，答对同步写入该词词级 `mastery`。
  - `backend/src/early_learning/api/content_routes.py`、`web/src/views/VocabWallView.tsx`、`web/src/visualizers/VocabListenQuizPanel.tsx`：
    1. `GET /api/vocab/{child_id}` 返回 `needs_review`、`streak`、`next_review_date`。
    2. 听音找卡答错必须上报 `correct: false`；答对以后端实际返回 `mastery.level`/`streak` 更新（消除首答乐观标 1 级刷新丢星错觉），并展示 `X/3` 连对小进度点；筛选栏新增「今日待复习」与「CVC 拼读词」。
- **数学/空间/宝宝教学穿帮修复**：
  - `web/src/visualizers/labs/NumberLineLab.tsx`、`NumberLineEstimatePanel.tsx`：高阶隐藏 `netSteps` 步数直报（答错后展开步弧提示）；估位揭晓时渲染完整刻度尺与偏差格数并排除连续同题。
  - `backend/src/early_learning/math_engine/number_sense.py`、`web/src/visualizers/labs/CompareAndShopLab.tsx`、`MiniShopPanel.tsx`：档 2 比多少范围真正扩至 11–20；小商店挑战模式隐藏实时总额进度条（结账时逐币点数核对）并支持 `excludeAnswer`。
  - `web/src/visualizers/spatial/ClockLab.tsx`、`HundredBoardLab.tsx`：拨表挑战默认隐藏电子表数字（提供可折叠“偷看电子表”提示）；百数表跳数新增「关灯挑战」开关（默认挑战不永久高亮下一格，错 2 次再提示）。
  - `web/src/visualizers/toddler/ToddlerSortLab.tsx`、`ToddlerShapeHomeLab.tsx`：分篮子每次动态洗牌打破固定左右交替；图形找家门洞随机乱序并排重。
  - `web/src/visualizers/NumberSenseVisuals.tsx`、`backend/src/early_learning/math_engine/m2_m3.py`：闯关内 `mini_shop` 嵌入精简硬币点击托盘（不再直抄标价）；`fair_share` 改用同色图标先数总数（不再双色预分剧透）。
- **全域掌握度精度与间隔重复直达**：
  - `backend/src/early_learning/api/content_routes.py`、`web/src/services/apiClient.ts`：所有数感/空间/宝宝实验页透传真实 `attemptNumber`，补全空间（`OrdinalQueueLab`/`SymmetryLab`/`ClockLab`）与宝宝数学角（4 页）的 `correct: false` 上报。
  - `qinzi_hub/domain/spaced_repetition.py`、`early_learning/orchestrator/insights.py`、`web/src/visualizers/TodayReviewBanner.tsx`、`web/src/views/ChildSubjectHub.tsx`：将空间 4 项、宝宝 4 项、自然拼读 4 项纳入间隔复习调度；`ReviewItem` 增加 `target_studio` 与 `target_tab` 字段，`TodayReviewBanner` 点击复习可直达对应工坊与子页签（如 `spatial_time:clock`、`phonics_lab:family`、`vocab_wall:quiz`）。

---

## Wave 2：主科内容做厚（数学 & 英语双核深度升级）

### Slice W2A — 数学闯关 M3、数感/空间工坊、宝宝数学角与客厅卡深化

**Scope & Files:**
- **数感实验室深化**（`web/src/visualizers/labs/*`、`math_engine/number_sense.py`、`content_routes.py`）：
  - `GET /api/math-labs/{child_id}/challenge` 读取 `child.math_stage` 与 `age_years` 给出默认推荐难度。
  - **快闪识数**：新增十格阵、双手手指、双排算珠表征及随机抖动散点；新增档 3（11–20 满十+零散）与三档闪速（2.2s / 1.4s / 0.85s），连准自动提示加速，轮末发放整轮星。
  - **青蛙数轴**：0–20 新增 `+5`/`+10`/`先跳到 10` 快捷分段跳弧；新增「问步数（`4 + ? = 9`）」与「两步连跳」题型；估位新增 0–50 / 0–100 档与独立技能 `number_line_estimate`。
  - **自由分盘**：拆分为「自由藏宝盒（持久化各数字集齐徽章）」「魔术遮盖猜数（对接后端 `plate_split`）」「三盘拆分」三模式，新增 11–20 档。
  - **比多少 & 小商店**：比多少扩至 4 问法（多几/少几/添几一样多/移几一样多）且随机上下行长短；小商店扩至 16+ 商品（含 2 元面值），新增「买 2 件合计」「预算限额选购」「20 元找零」与「最少张数聪明小掌柜」夸奖。
  - 4 个子页统一引入 5 题微回合进度条与温和休息小结。
- **数学闯关 M2/M3、波波找错与客厅数学卡**（`math_engine/{generator,m0_m1,m2_m3}.py`、`MathCpaScaffolds.tsx`、`BuggyRobotBoard.tsx`、`director_math_deck.py`、`BrotherDirectorView.tsx`）：
  - `build_m2_m3_problem` 真正消费 `difficulty`；M3 扩至 6 技能（补齐 `word_problem_2step`、`balance_substitute`、扩充 `word_problem_1step` 至 6+ 加减场景、扩充 `fair_share` 至 2/3/4 份与更多总数、`reverse_story` 补加法逆向 `? + a = b`）。
  - `break_ten_sub` 升级为双十格“点击从满十盒中划掉减数”真实交互；`pattern_ab` 扩 `ABC`/`ABB`/中空规律并在 M0 高掌握度启用 `difficulty=2`。
  - **迷糊机器人波波**：扩充 6+ 对应技能的图文草稿板模板（计数漏数、破十错借位、数轴跳反、找零算错、逆向加减反了、天平加错边），并在揪出错误步后增加“帮波波修好正确数字”二段交互。
  - **客厅数学卡**：新增场景筛选（无道具 / 餐桌 / 积木玩具 / 睡前）、单卡「换一张」（不扣奖励星）、2 岁简化 / 4 岁进阶变式、以及「独立搞定 / 一起完成 / 下次再玩」三态反馈。
- **空间与时间工坊深化**（`web/src/visualizers/spatial/*`）：
  - 排队分 3 阶（L1 左右第几/前几 → L2 后面/之间/邻居 → L3 两头求总数 & 3×4 电影院二维座位）。
  - 对称扩至 12+ 分级模板（含双色选色对称 & 水平倒影）+ 新增**「魔法镜像自由画板」**（画左显右，可保存成作品入成长册）。
  - 小闹钟覆盖全部 12 小时、分 3 阶（整点 → 半点 → 一刻钟 & 过 1 小时/半小时经过时间），支持拖拽分针联动时针旋转 + 昼夜天空背景。
  - 百数表跳数延长至 40/100 并新增「任意数起 +10 竖跳」「单双数彩虹染色」；十字谜题分 3 阶含仅上下邻居与 3 格残缺拼图。
- **宝宝数学角深化**（`web/src/visualizers/toddler/*`）：
  - 全 4 页增加「2 岁启蒙 / 3.5 岁进阶」分档与 3–5 题小回合庆祝。
  - 喂恐龙：支持点/拖果子喂进嘴并播放吃光动画，扩充 4 只动物与「两只动物公平分喂」玩法，进阶档隐藏常亮绿点。
  - 分篮子：扩充至 8+ 主题池，新增 3 篮分类与「同一批玩具换规则二次分类」，收尾联动点数比较。
  - 排大小：增加 2 项比大/比小入门档 + 扩充长短、高矮、跷跷板轻重 4 大测量维度。
  - 找图形：扩至 7 种图形（含旋转/缩放守恒与生活实物找图形）；小猫躲猫猫扩至 6 方位（上/下/里/外/前/后）实景 3 选 1，拆分独立技能 `toddler_position`。

---

### Slice W2B — 英语词库/单词墙、磨耳朵、自然拼读屋与森林小剧场深化

**Scope & Files:**
- **词库扩充与有声单词墙深化**（`early_learning/curriculum/catalog.py`、`english_engine/{vocabulary,phonics_data,tts_prewarm_english}.py`、`web/src/views/VocabWallView.tsx`、新增 `web/src/visualizers/english/{VocabDetailModal.tsx,VocabMemoryMatch.tsx,VocabSpeakQuiz.tsx}`）：
  - 拆分 `body` 与 `family`，补齐家人（`mom/dad/sister/brother/baby`）、身体（`eye/ear/mouth/foot/head`）、天气、情绪、服饰等高频词，总词库扩至 **100+ 词**；修正 E3 统一 `#10B981` 配色并为复用图词提供清晰视觉区分徽标/独立 SVG 标识。
  - 单词墙新增**单卡闪卡详情抽屉**（常速/慢速朗读、CVC 音素逐块点读、情境例句朗读、麦克风开口跟读打卡）。
  - 测验区支持 3 种模式切换：听词找卡（现有）、**看图开口说（麦克风包容评测）**、**听音翻牌配对（4–6 对 Memory Match）**。
- **宝宝磨耳朵深化**（`web/src/views/ToddlerEnglishView.tsx`、`web/src/data/toddlerEnglishData.ts`）：
  - 按生活场景拆为 5 组主题包（动物叫声/水果颜色/身体五官/交通出行/睡前晚安）复用 `CORE_VOCAB` 词 ID；移除答错中文直译，改用英文情境引导 + 视觉提示；答对加入低门槛拟声学叫声互动与 5 题微回合徽章，同步回写词级听辨记录；歌谣增加节拍视觉跳动点亮、一键顺序连播与睡前循环，并上报 `toddler_en_chant`。
- **自然拼读屋 5 阶深化**（`web/src/views/PhonicsLabView.tsx`、`web/src/visualizers/english/*`、`web/src/data/{phonicsCatalog,wordFamiliesAndSight}.ts`、`backend/src/early_learning/api/english_routes.py`）：
  - 读取 `child.english_stage` 自动推荐对应阶段标签。
  - 音素意识扩至 24+ 题，新增尾音、短元音辨析、拍手数音节、挑异类（Odd-One-Out）。
  - 26 字母自然音测验拆「L1 看图听音 / L2 纯听孤立音素」，持久化 26 字母个人薄弱度（错字母高频优先抽），增加大小写配对与字母描红小练。
  - CVC 词族补全 `a/e/i/o/u` 五大短元音 **40+ 词**（修复缺失的短元音 `i` 族与混装 `short_u`），新增**听音拼词（选首音 / 选中间元音 / 三格磁贴拼写）**与二合字母（`sh/ch/th/ck`）、Magic-E 进阶卡。
  - 高频词扩充至 **40+ Dolch 视觉词**、20+ 分级拼句任务，开放麦克风整句朗读反馈；自由造句支持一键存图留念。
- **森林小剧场深化**（`english_engine/{roleplay_catalog,roleplay_theater}.py`、`api/english_routes.py`、`web/src/views/ForestTheaterView.tsx`、`web/src/visualizers/theater/*`、`web/src/services/useForestTheater.ts`）：
  - 道具卡右上角增加**独立试听喇叭**（先听再说，点卡片主体才提交）；麦克风改为点按启停（最长 6 秒自动结束）；收到 `recast_sentence_en` 后新增可选**「金话筒跟读挑战」**。
  - 传入 `child.age_years` 与 `child.english_stage` 动态控句长与难度；引入前幕选择驱动第 2/3 幕动态分支/台词呼应。
  - 新增持久化**「剧场勋章与道具收藏柜」**（SQLite 持久化已收集勋章、道具与演出纪念卡）、扩充睡前剧目至 2 部、新增**「角色反串模式（孩子当店长）」**与**「自选主角/场景 AI 定制小剧场」**；保留本场孩子浏览器原声片段在谢幕时与 AI 角色合演回放；命中 `CORE_VOCAB` 词同步反哺单词墙掌握度。
- **律动英语卡深化**（`director_english_deck.py`、`BrotherDirectorView.tsx`）：补场景筛选、单卡“换一张”、分句慢读、关联词点读条与 `due_word_ids` 动态融入。

---

## Wave 3：创作力与家庭情感价值拉满

### Slice W3A — 神笔涂色板、短篇绘本屋、故事窝晚安伴睡深化

**Scope & Files:**
- **私有媒体存储底座（供 W3A 家长晚安录音/小画家解说 & W3B 成长照片/童声共用）**：
  - Create: `qinzi-hub-internal-platform/src/qinzi_hub/repository/media_store.py`、`play-together-early-learning/backend/src/early_learning/api/media_routes.py`
  - 契约：`POST /api/media/upload`（`multipart/form-data`，按租户存 `data/media/{user_id}/{child_id}/{media_id}.{ext}`，严格校验 MIME 白名单 `image/jpeg|png|webp` ≤ 5MB、`audio/webm|mp4|mpeg|wav|ogg` ≤ 10MB）、`GET /api/media/{media_id}`（认证且校验 `user_id` 归属）、`DELETE /api/media/{media_id}`。
- **神笔涂色板升级**（`web/src/views/MagicDrawingBookView.tsx`、`web/src/visualizers/{DrawingCanvas,DrawingIdeaComposer,DrawingGalleryGrid}.tsx`、`early_learning/orchestrator/printable_and_stickers.py`、`qinzi_hub/safety/guardrails.py`、`qinzi_hub/gateway/image_studio.py`）：
  - **双层分层画布 + 油漆桶填色（Flood Fill）**：拆分涂色层与顶层线稿保护层（擦/涂不毁轮廓线）；新增 Redo、清空二次确认、`localStorage` 草稿自动保存、「仅保存我的手绘（不耗 AI 额度）」通道。
  - 扩充至 **16 色 + 蜡笔/半透明水彩/彩虹笔/趣味贴纸印章**；内置底稿扩至 **15+ 主题矢量线稿**，并新增**「说一句话 AI 生成专属黑白涂色线稿（线上涂色 + A4 打印）」**；英文词块配图文/语音提示且不清空自定义输入。
  - 开放 **5 种变身画风**（水彩绘本 / 软萌黏土 / 立体贴纸 / 国风青绿 / 蜡笔手账）；画册支持全屏灯箱 + 原稿/成品滑块对比、修复下载跟随当前展示图、一键**「换画风再变一次」**、**「用这幅画编一本短篇绘本」**以及录制 **5 秒小小画家语音解说**。
- **短篇绘本屋升级**（`early_learning/agents/{storybook_studio,storybook_script,storybook_rendering}.py`、`qinzi_hub/repository/storybook_store.py`、`api/content_routes.py`、`web/src/views/StorybookStudioView.tsx`、`web/src/visualizers/Storybook*.tsx`）：
  - 新增 `PATCH /api/storybooks/{book_id}` 支持逐页微调中英文文案、书名、高亮词、调整页序与增删页；新增 `POST /api/storybooks/{book_id}/sequel`（复用 `character_bible_en` 与前作梗概续写第 2 集）。
  - 首页成图后，后续页与单页微调重绘支持通过 `image_studio.edit_image` 携带角色参考图/原页图锁角色连戏。
  - 创作面板新增画风（5 种）、页数档（4/6/8 页）、「主角融入宝贝昵称与兴趣」开关，语音输入改为点按启停不限 4 秒。
  - 编剧输出附带每页 1 句 `parent_prompt_zh`（亲子共读提问）与书末 2 道互动回顾题；点击 `highlight_words` 弹出中文释义卡并支持「加入单词墙复习」；新增朗读音色切换（精选 4 种）、单页原图下载、书架搜索/收藏/已读角标。
- **故事窝晚安伴睡升级**（`story-nest-bedtime-tales/backend/src/story_nest/*`、`web/src/views/BedtimeNestView.tsx`、`web/src/visualizers/Bedtime*.tsx`、`web/src/services/bedtimeAudio.ts`）：
  - 新增「自由晚安想法 / 情绪安抚主题（怕黑、分房睡、入园焦虑、想念家人、安静收心）」与麦克风语音记录今日小回忆；为每系列保存连续剧记忆摘要供下晚承接；支持可选生成 1 张暗调低饱和星空封面。
  - 新增可选「2 分钟月亮呼吸睡前仪式」动画；开放 4 种温柔睡前声线、语速微调（0.7x–0.95x）、人声/环境音独立音量滑块、扩充海浪/林风/摇篮和弦白噪音并支持「故事播完继续保留白噪音」。
  - 新增**「家长 20 秒专属晚安吻录音」**（复用 `/api/media/upload` 存每孩专属开场/结语语音，每晚故事自动播放）。
  - 片单支持「仅晚安番 / 全部故事」筛选、单集循环、队列重排与就地删除晚安故事。

---

### Slice W3B — 小脚印成长册、家庭时光与家长行动台深化

**Scope & Files:**
- **Schema 扩展模块**：Create `qinzi-hub-internal-platform/src/qinzi_hub/repository/schema_extensions.py`（由 `schema.py:initialize_database` 调用，确保 `schema.py` 不超 350 行）。
  - 幂等增量列：
    - `children`: `birth_date TEXT DEFAULT ''`, `gender TEXT DEFAULT ''`, `hidden_studios_json TEXT DEFAULT '[]'`, `bedtime_hour INTEGER DEFAULT 21`
    - `growth_milestones`: `media_urls_json TEXT DEFAULT '[]'`, `audio_url TEXT DEFAULT ''`, `location_zh TEXT DEFAULT ''`
    - `family_habits`: `category TEXT DEFAULT 'companion'`, `time_of_day TEXT DEFAULT 'any'`, `schedule_rule TEXT DEFAULT 'daily'`
    - `family_habit_checkins`: `companion_role TEXT DEFAULT 'family'`, `photo_url TEXT DEFAULT ''`, `mood_tag TEXT DEFAULT ''`
- **小脚印成长册升级**（`tiny-steps-growth-album/backend/src/tiny_steps/*`、`web/src/views/GrowthAlbumView.tsx`、`web/src/visualizers/GrowthMilestoneComposer.tsx`、新增 `web/src/visualizers/growth/{BodyGrowthChart.tsx,GrowthYearReviewModal.tsx,GrowthPrintPreview.tsx}`）：
  - 新增 `PATCH /api/growth-album/{child_id}/milestones/{milestone_id}` 编辑手记；开放 16 图标选择、地点标签、多图上传（前端压缩 + 九宫格灯箱查看）与童言原声录制回放；画作卡片支持点击放大与「手绘原稿 ↔ AI 水彩」对比。
  - 上线**「身高体重成长曲线」**（SVG 折线图、环比增幅、0–7 岁标准参考带）并在每条时间轴足迹自动计算展示精准月龄（如「4 岁 5 个月」）。
  - 后端支持按年月分组、分页加载、关键词检索，并聚合「家庭时光」高光打卡；前端新增专属纪念册打印预览（封面统计 + 时间区间筛选 + 防跨页断行）与「月度/年度成长回顾卡」导出。
- **家庭时光升级**（`family-moments-companion/backend/src/family_moments/*`、`web/src/views/FamilyMomentsView.tsx`、`web/src/visualizers/FamilyHabitComposer.tsx`、新增 `web/src/visualizers/family/{FamilyHistoryWall.tsx,FamilyBatchCheckinModal.tsx}`）：
  - 新增 `GET /api/family-moments/{child_id}/history?month=YYYY-MM` 支持点击日历钻取任意日期及「陪伴回忆墙」瀑布流；打卡支持「一键同步珍藏到小脚印」。
  - 支持**陪伴者角色**（爸爸/妈妈/祖辈/全家）、可选现场照片与情绪贴纸、**「多孩协同一次打卡」**（一次操作为选中的多个孩子同时记账与发星）。
  - 补齐习惯编辑（`PATCH`）、排序（复用 `sort_order`）、归档恢复回收站、分龄习惯模板库、排期规则（每天/工作日/周末/每周 N 次）与时段分组（晨间/放学/睡前）、显式 `category`（取代周报脆弱关键字匹配）。
  - 开放 24 小时内补签昨日、当日撤销误点（原子回退对应星事件）与清空小记；新增 7/21/30 天家庭徽章与「本周全家共同陪伴目标」。
- **家长控制台升级为“行动台”**（`web/src/views/ParentConsoleView.tsx`、`web/src/visualizers/{ParentChildCard,ParentMasteryPanel,ChildProfileEditor}.tsx`、`early_learning/api/insights_routes.py`）：
  - `ChildProfileEditor` 增加 `birth_date`、`gender`、分孩工坊可见性开关与晚安就寝时间；在 `ParentChildCard` 增加直达「小脚印成长册」「家庭时光」的快捷入口。
  - `ParentMasteryPanel` 支持展开全部词汇掌握矩阵（已熟练 / 练习中 / 易错待复习）与数学/拼读薄弱项明细，并提供「加入今日优先复习」与「仅打印薄弱项练习纸」一键行动按钮。
  - `M0–M3`/`E0–E3` 选择器补齐通俗能力目标说明与自动晋级进度条；将 `child.interests` 接入数学题目图标偏好、绘本默认主角建议与练习纸主题插图。

---

## Wave 4：产品形态跃迁（每日主线 + 贴纸集邮册 + 姐弟共玩 + 周末亲子）

### Slice W4A — 今日 3 步探险清单、森林贴纸集邮册与姐弟双人共玩

**Scope & Files:**
- **今日 3 步探险清单**：
  - Backend: `early_learning/orchestrator/daily_plan.py` + `GET /api/children/{child_id}/daily-plan`（结合当前时段如 ≥20:30 推荐晚安伴睡、到期复习队列、五维发展缺口与孩子年龄自动生成 3 个 5 分钟微步骤，并聚合计算当日“微完成轮数”覆盖所有实验/拼读/剧场/绘本/打卡，3 步全完自动触发每日满贯 `+3 ⭐`）。
  - Frontend: `web/src/visualizers/DailyAdventureCard.tsx` 嵌入 `ChildSubjectHub.tsx` 顶部主位；孩子主页模式切换接入家长 PIN 防护（若家长开启了 PIN 门禁）。
- **独立「森林贴纸集邮册 & 星罐皮肤」**：
  - Backend: `qinzi_hub/domain/achievements.py`、`qinzi_hub/repository/achievement_store.py`（表 `child_badge_unlocks`、`child_sticker_boards`），与 AI 画作 `stickers` 解耦；自动计算解锁 24+ 枚插画成就贴纸（跨学科里程碑、连续活跃、剧场通关、绘本阅读量、家庭习惯连胜）及 4 套星罐皮肤（森林蜜罐 / 银河星瓶 / 彩虹云罐 / 月亮灯笼）。
  - Frontend: `web/src/views/StickerAlbumView.tsx`（或嵌入 `StarJarModal` + 独立全屏场景板），支持孩子把已解锁贴纸自由拖拽摆放在森林/海底/星空场景板上保存并切换星罐皮肤。
- **姐弟一起玩双人桌（Sibling Co-Play）**：
  - Frontend: `web/src/views/SiblingCoPlayView.tsx`（当家庭有 ≥2 位孩子时在 `HomeLandingView.tsx` 展示入口），提供 2 种零冲突双人模式：① **小老师考考你**（大宝看英文词/数感卡读题或提示，二宝拍大图作答，双方共同赢星星）；② **全家合力大心愿进度条**（汇总所有孩子的共享家庭目标进度）。

---

### Slice W4B — `weekend-kids-family-outing`（周末亲子副驾驶）从 0 到 1 落地

**Scope & Files:**
- **新建 uv workspace 子包**：
  - `weekend-kids-family-outing/backend/pyproject.toml`
  - `weekend-kids-family-outing/backend/src/weekend_outing/{__init__.py,domain.py,schema.py,store.py,planner.py,api/__init__.py,api/app.py,api/routes.py}`
  - `weekend-kids-family-outing/backend/tests/test_weekend_outing.py`
  - 注册进根 `pyproject.toml`（dependencies、uv workspace members、pytest testpaths）与 `Dockerfile`、挂载进 `early_learning/api/app.py`。
- **后端核心契约**：
  - 数据表（归属 `user_id` 家庭级共享）：`outing_places`（私家宝藏去处：名称、室内外、雨天可用、车程分钟、推车/母婴友好、适龄范围、预约提示、去过次数、避坑笔记）、`outing_plans`（出游计划：日期、晴天/雨天方案 JSON、寻宝 BINGO 任务 JSON、打包清单 JSON、状态 `planned|completed`、复盘评分/笔记/照片）、`outing_packing_templates`（玩水/公园/博物馆/露营可复用清单）。
  - API 路由：
    - `GET/POST/PATCH/DELETE /api/weekend-outing/places`
    - `GET/POST/PATCH/DELETE /api/weekend-outing/plans`
    - `POST /api/weekend-outing/plans/generate`（读取家庭全部孩子的年龄、兴趣、`math_stage`、`english_stage`，用 `LLMGateway` 生成含午睡/用餐缓冲的「晴天方案 + 雨天备选」及 6–8 项零屏户外研学寻宝任务 BINGO）
    - `POST /api/weekend-outing/plans/{plan_id}/complete`（复盘闭环：记录评分/照片/金句，自动为参与孩子写入 `tiny_steps` 的 `outing` 里程碑、自动点亮当日 `family_moments` 户外打卡、发放 `+2 ⭐`，并返回可直接送入 `story-nest` 的 `bedtime_memory_seed` 文案）。
- **前端界面与全矩阵串联**：
  - 新增 `web/src/views/WeekendOutingView.tsx`、`web/src/services/outingApi.ts`、`web/src/types/outing.ts`、`web/src/visualizers/outing/{OutingPlaceCard.tsx,OutingPlanBuilder.tsx,OutingBingoPrint.tsx,OutingRecapModal.tsx}`。
  - 注册进 `studioCatalog.ts`、`studioRegistry.tsx`（设 `exemptTimeLock: true`）、`HomeLandingView.tsx`、`ParentConsoleView.tsx`；在 `ParentStarsWishPanel` 兑现外出类心愿时支持一键跳转「创建周末出游计划」；出游复盘页提供「今晚把这次出游讲成晚安故事」一键直达 `BedtimeNestView` 并预填今日回忆。

---

## 执行调度与验收清单

| 切片 | 执行者配置 | 预期核心交付与验收指标 |
|---|---|---|
| **W1A** | `gemini-helium` (`thought_level: "xhigh"`) | 打印中心重做 + 护眼豁免 + 书架隔离 + 晚安导语 + 头像/星罐/周报/成长册修正；全量单测与构建绿 |
| **W1B** | `gemini-helium` (`thought_level: "xhigh"`) | 英语 `micro_story` 激活 + 词墙复习闭环 + 数学/空间/宝宝去穿帮 + 全域复习直达；全量单测与构建绿 |
| **W2A** | `gemini-helium` (`thought_level: "xhigh"`) | M3 扩 6 技能 + 波波 6 主题 + 数感/空间/宝宝数学角/客厅数学卡全面加厚；全量单测与构建绿 |
| **W2B** | `gemini-helium` (`thought_level: "xhigh"`) | 100+ 词库 + 词卡详情/麦测/翻牌 + 磨耳朵/拼读 5 阶 + 剧场试听/跟读/分支/收藏柜；全量单测与构建绿 |
| **W3A** | `gemini-helium` (`thought_level: "xhigh"`) | 私有媒体底座 + 双层油漆桶涂色板/AI 线稿/多画风 + 绘本编辑续写锁角色 + 晚安呼吸/安抚/家长录音 |
| **W3B** | `gemini-helium` (`thought_level: "xhigh"`) | 小脚印照片/童声/身高体重曲线/纪念册 + 家庭时光回忆墙/角色/多孩打卡/补签 + 家长行动台 |
| **W4A** | `gemini-helium` (`thought_level: "xhigh"`) | 今日 3 步探险清单 + 独立森林贴纸集邮册与星罐皮肤 + 姐弟双人共玩桌 |
| **W4B** | `gemini-helium` (`thought_level: "xhigh"`) | `weekend-kids-family-outing` 完整后端子包 + 前端视图 + 寻宝 BINGO 打印 + 全矩阵闭环 |

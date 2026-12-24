# qinzi-hub-internal-platform（亲子中台）

> **团队与家庭内部统一聚合底座（Python 包：`qinzi_hub`）**

## 账号认证与用户隔离

- `domain.auth`、`safety.password`、`safety.session_auth`、`repository.auth_repo.AuthRepository` 已提供用户名校验、scrypt 密码哈希、邀请码与会话持久化；会话存储 token 哈希，对外返回 `PublicUser` / `UserSessionInfo`，不返回凭据。
- 学习应用通过 `api/auth_deps.py` 解析 HttpOnly `family_session` Cookie；变更请求校验同源 Origin / Referer 与 `X-Requested-With: fetch`。未登录返回 401，非管理员访问管理员接口返回 403。
- 孩子、掌握度、每日会话、战报、贴纸与绘本仓储均显式传入 `user_id`，校验孩子归属并过滤读写。新用户自行创建孩子档案，历史存量数据通过首个管理员认领，不会为每个账号复制固定姐弟档案。
- `AuthAdminStore` 已支持修改显示名、更新密码、查询/吊销设备会话和启停账号；修改密码与会话吊销、禁用账号与全部会话失效在同一事务完成。`Principal.session_id` 标识当前设备，设备最近活跃时间由认证依赖节流刷新。

## AI 网关与配额治理

- `LLMGateway` / `OpenAIAdapter` 兼容单密钥与 4 槽位自动故障转移、`fast` / `reasoning` 路由、脱敏日志、费用估算和离线降级。
- `AiUsageRepository` 以用户和自然日持久化 AI / 生图 / TTS / STT 调用与估算费用，并提供并发预留、结算和配额查询。`CostTracker` 的进程内预算账本与用户每日配额分别承担网关保护和账号用量治理。
- `UserQuotaPolicy` 三个维度为每日 USD 预算、AI 调用数和生图数；任一维度 0 表示不限额。仓储已提供用户覆盖、清除覆盖、解析有效策略与全员今日统计能力。
- 前端治理台通过冻结的 `/api/admin/users` 及其 `status`、`reset-password`、`quota` 子端点展示全员汇总、管理账号和编辑覆盖；修改本人密码时 400 表示当前密码错误，保留登录态，401 才进入登录门；429 展示额度恢复提示。

## 共享预热 TTS 缓存

- `gateway.tts_cache.CachedTTSService` 已支持用户缓存 → 只读共享缓存 → 上游合成的查找顺序。
- `tts_cache_key` 对规范化文本、voice、style、speed 计算版本化摘要；`speak_with_meta` 返回 `audio`、`from_cache` 与 `cache_source`（`none` / `user` / `shared`）。新合成音频仅写用户缓存，不回写共享预热库。
- 缓存读取限制在指定目录内，拒绝越界符号链接；用户隔离目录建议为 `tts_cache_dir / user_id`，共享预热目录为 `tts_cache_dir / "_shared"`。
- 学习应用 Phase 2A 的接线契约要求：命中用户或共享预热缓存不调用上游、不扣账号配额；网关、`/me`、bootstrap 和家长控制台统一使用 `resolve_user_quota_policy`。中台能力已落地，应用接线与端点联调由 Phase 2A 验收。

## 孩子、历史与绘本仓储

- `SQLiteLearnerRepository` 使用 WAL 模式，提供孩子档案、掌握度升降级、逐日学习秒数、家长 PIN 奖励时间与贴纸收藏。`ChildProfile.daily_limit_seconds` 默认 0（不限时），限时由家长主动设置；不限时仍累计真实学习秒数。
- `LearnerHistoryStore` / `list_session_history` 按日期升序补齐指定天数的零值记录；`list_reports` 按日期降序返回历史战报。前端使用 `/api/parent/children/{child_id}/history?days=14` 展示分钟、任务、活跃天数与历史战报。
- `StorybookRepository` 持久化用户所属绘本和逐页插画，支持 `mark_illustrating`、`finish_illustrating(partial_reason=...)`、`set_page_image(only_if_empty=True)`。全部页就绪后自动恢复 ready 并清空中断原因。
- 前端按冻结契约调用 `fill-missing` 补画缺页、携带可选 instruction 重绘单页，轮询刷新绘制状态；支持双语/中文/英文朗读、语速和整本 A4 打印。练习纸以 seed / subject 获取确定性题单，可独立打印家长答案页。
- `ChildSafetyGuard` 保留防剧透与儿童内容拦截；护眼门禁使用真实档案限额，423 展示休息/家长解锁，工坊在页面可见时每 15 秒发送一次轻心跳，锁定时停止计时。

## 前端交付验证

在 `play-together-early-learning/web` 使用仓库锁文件：

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
```

前端测试覆盖账号会话状态、邀请链接解析、认证隔离的浏览器历史、14 天汇总、绘本补画/朗读、W1–W4 功能切片和 HTTP 契约；不依赖上游 AI 或生产数据库。

## 私有媒体、成就、共玩与运维工具

- **私有家庭媒体（`repository.media_store` / `repository.media_checks`）**：按 `data/media/{user_id}/{child_id}/{media_id}.{ext}` 隔离存储家庭照片、童言录音、手绘原稿与家长晚安吻录音，严格校验 MIME 白名单、文件头魔数、单文件上限与每户空间配额，并跨表检查引用防止误删。
- **增量 Schema 扩展（`repository.schema_extensions`）**：通过幂等建表与 `PRAGMA table_info` 增量加列维护儿童档案、成长里程碑、家庭习惯及打卡扩展字段，保持历史 SQLite 库零破坏升级。
- **成就贴纸与双人共玩（`domain.achievements` / `repository.achievement_store`、`domain.coplay` / `repository.coplay_store`、`repository.bedtime_memory_store`）**：提供 24+ 成就贴纸与 4 套星罐皮肤、自由贴纸场景板、家庭合力心愿及晚安连载记忆持久化。
- **备份与孤儿媒体清理**：`scripts/backup_family_db.py` 同时完成 SQLite 在线一致性快照及 `data/media`、`data/drawings` 校验压缩归档与留存清理；`scripts/gc_orphan_media.py` 默认以 dry-run 审计超期未引用的媒体行与孤立磁盘文件（传入 `--delete` 才在事务内复核引用后清理）。

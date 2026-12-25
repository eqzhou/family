# qinzi-hub-internal-platform（亲子中台）

> **团队与家庭内部统一聚合底座（Python 包：`qinzi_hub`）**

## 账号认证、用户隔离与独立入口安全基线

- `domain.auth`、`safety.password`、`safety.session_auth`、`repository.auth_repo.AuthRepository` 提供用户名校验、scrypt 密码哈希、邀请码与会话持久化；会话存储 SHA-256 token 哈希，对外返回 `PublicUser` / `UserSessionInfo`，不返回凭据。
- 主站应用通过 `early_learning/api/auth_deps.py`、4 个伴学独立入口通过共享模块 `qinzi_hub.safety.standalone_app`（`configure_standalone_app`）与 `qinzi_hub.safety.body_limit`（`MaxBodySizeMiddleware`）统一落实 HttpOnly `family_session` Cookie、90 天滑动续期、`last_seen_at` 节流刷新、同源 CSRF 双因子校验、CORS（放行 `Content-Type` / `X-Requested-With` / `X-Parent-Pin`）及流式请求体大小拦截（413）。
- 孩子、掌握度、每日会话、战报、贴纸、绘本、星星罐与私有媒体仓储均显式传入 `user_id` 校验归属并过滤读写；删除孩子档案在事务内级联清理子表并校验跨孩子共享媒体引用。
- `AuthAdminStore` 支持修改显示名、更新密码、查询/吊销设备会话和启停账号；修改密码与会话吊销、禁用账号与全部会话失效在同一事务完成。

## AI 网关与配额治理

- `LLMGateway` / `OpenAIAdapter` 兼容单密钥与 4 槽位自动故障转移、`fast` / `reasoning` 路由、脱敏日志、费用估算和离线降级。
- `AiUsageRepository` 以用户和业务自然日（`APP_TIMEZONE`）持久化 AI / 生图 / TTS / STT 调用与估算费用，并提供并发预留、失败退款和配额查询。
- `UserQuotaPolicy` 三个维度为每日 USD 预算、AI 调用数和生图数（任一维度 `0` 表示不限额），已接入管理员治理台 `/api/admin/users` 及其 `status`、`reset-password`、`quota` 子端点。

## 共享预热 TTS 缓存与私有媒体存储

- `gateway.tts_cache.CachedTTSService` 按「用户缓存 → 只读共享预热缓存（`_shared`）→ 上游合成」顺序查找；命中缓存不调用上游、不扣账号配额；仅缓存有表现力的 `gpt-4o-mini-tts*` 音频，上游不可用时由前端无缝降级至浏览器原生语音。
- `repository.media_store.MediaStore` 提供租户隔离的家庭实拍照片、童言录音与手绘私有存储，落实 MIME 归一化、文件魔数校验、单文件与用户总量配额、原子落盘、路径遍历拦截以及删除前跨表引用计数检查。

## 孩子、历史、绘本与全量备份

- `SQLiteLearnerRepository` 与各业务仓储统一使用 `sqlite_conn.py`（WAL + `busy_timeout=5000` + `foreign_keys=ON`），覆盖孩子档案、掌握度矩阵、遗忘曲线、星星罐、绘本进度与学习续学状态。
- 根目录运维脚本 `scripts/backup_family_db.py` 支持 WAL 安全在线备份 SQLite、同步打包 `media/` 与 `drawings/` 资产并生成 SHA-256 `manifest.json`，可通过 `--verify-restore <snapshot>` 执行只读完整性与跨表媒体引用校验。

## 验证命令

```sh
# 后端规范检查与全仓 UTC 单测
uv run ruff check .
TZ=UTC uv run pytest -q

# 前端类型检查、单测与生产构建（play-together-early-learning/web）
pnpm --dir play-together-early-learning/web install --frozen-lockfile
pnpm --dir play-together-early-learning/web typecheck
pnpm --dir play-together-early-learning/web test
pnpm --dir play-together-early-learning/web build
```

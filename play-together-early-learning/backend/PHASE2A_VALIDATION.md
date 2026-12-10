# Phase 2A 后端交付记录

分支：`eqzhou/auth-phase2a-backend`。基线：`78fa114`。已完整读取冻结契约并复用 Phase 1 的 auth、password、session_auth、quota、auth_deps 与 artwork 底座。

## 实现结果

- 新增 users、auth_sessions、invite_codes、user_settings、ai_usage_daily，幂等迁移六张业务表的 user_id 与 children.created_at，保留历史行与 parent_pin；生产初始化不再预置孩子。
- 注册、邀请码校验及核销、首位 admin 和 legacy_owner 认领在同一 BEGIN IMMEDIATE 事务中完成；会话只保存 Token 哈希，支持滑动续期与吊销。
- 全部业务仓储方法显式接收 user_id，读写删除绑定属主；孩子删除级联清理业务表、内存会话和租户画作。公开 LearnerRepository 契约独立为 learner_port.py，孩子档案逻辑独立为 child_profiles.py。
- 认证、管理员邀请码、空孩子引导、免 PIN 家长台与档案 CRUD 已接通；所有业务路由使用 require_principal，全部变更使用 verify_csrf，并严格校验 Origin/Referer。
- 移除画作 StaticFiles 挂载，使用鉴权 FileResponse 和租户路径；仅 legacy owner 可读旧根目录画作。TTS 磁盘缓存也按用户独立保存。
- QuotaGateway 在实际调用边界做原子配额预占，覆盖绘本后台并发、生图、重绘、TTS、STT、角色扮演和学习 Agent 调用。成功图片按每张 USD 0.03 估算，失败图片释放图像/费用预占但保留调用尝试计数；LLM/TTS/STT 记录调用数，当前 Gateway 协议未提供逐用户 Token/语音账单成本。
- 普通用户预算使用冻结的 sanitize_budget_summary_for_principal 脱敏；超限统一 429 + Retry-After；TTS 命中缓存不调用远端、不消耗额度。
- 发布探针按字段判断扩展后的 /api/auth/status；CORS 显式来源，拒绝凭证与通配符组合。

## 实测命令与完整输出摘要

1. `uv run ruff check .`：退出码 0，输出 `All checks passed!`。
2. `uv run pytest -v`：Python 3.13.13，pytest 9.2.0，收集 99 项；最终输出 `1 failed, 98 passed in 5.03s`，退出码 1。
3. 唯一失败：`play-together-early-learning/backend/tests/test_orchestrator_api.py::test_full_sister_explorer_and_brother_director_api_flows`，第 149 行 `assert spa_res.status_code == 200` 实际 404；原因是本 worktree 没有构建 `play-together-early-learning/web/dist`。该测试此前的认证、学习流程、家长报告、心跳、生图与打印全部断言通过。此例符合任务明确允许的 SPA HTML 环境例外，未跳过、xfail 或削弱原断言。
4. 新增的 16 项认证隔离与配额专项全部通过（5 项仓储测试 + 11 项 API 测试，含参数化双维限流）。覆盖老库幂等迁移和首次认领、并发单次邀请码、邀请码过期/核销/作废、Session 续期/吊销/过期、禁用登录、跨户仓储和全业务路由、画作与内存 session_id、CSRF、空孩子态、预算脱敏、单户费用/次数/生图限额、并发绘本部分完成、重绘、语音缓存命中和跨用户缓存隔离。
5. `bash -n scripts/activate_family_release.sh`：退出码 0，无输出。
6. `git diff --check`：退出码 0，无输出。

## 剩余事项和兼容说明

- 集成前端构建产物后重跑唯一 SPA HTML 用例；本任务未写入 web/，也未修改锁文件、全局配置或真实业务库。
- 后台绘本在生成期间到达配额时停止后续远端调用并保存 partial；同步等待生成或显式调用其他 AI 端点时返回标准 429。
- 原业务测试通过显式测试账号/孩子夹具和真实登录 Cookie 继续执行；生产新用户仍为空孩子列表。删除不属主或不存在的贴纸/绘本统一 404，旧幂等成功断言已按冻结语义改为 404。
- 所有改动仅位于授权的两个后端目录与发布脚本；`test_engines.py` 为纯引擎测试，无需认证适配且原样通过。

## 修改文件

- `play-together-early-learning/backend/src/early_learning/agents/storybook_studio.py`
- `play-together-early-learning/backend/src/early_learning/api/app.py`
- `play-together-early-learning/backend/src/early_learning/api/auth_deps.py`
- `play-together-early-learning/backend/src/early_learning/api/content_routes.py`
- `play-together-early-learning/backend/src/early_learning/api/english_routes.py`
- `play-together-early-learning/backend/src/early_learning/api/schemas.py`
- `play-together-early-learning/backend/src/early_learning/artwork.py`
- `play-together-early-learning/backend/src/early_learning/orchestrator/printable_and_stickers.py`
- `play-together-early-learning/backend/src/early_learning/orchestrator/session.py`
- `play-together-early-learning/backend/tests/test_audit_fixes.py`
- `play-together-early-learning/backend/tests/test_english_scientific.py`
- `play-together-early-learning/backend/tests/test_learning_progress.py`
- `play-together-early-learning/backend/tests/test_orchestrator_api.py`
- `play-together-early-learning/backend/tests/test_polish_features.py`
- `play-together-early-learning/backend/tests/test_review_hardening.py`
- `play-together-early-learning/backend/tests/test_storybook_freeform.py`
- `play-together-early-learning/backend/tests/test_storybook_recovery.py`
- `qinzi-hub-internal-platform/src/qinzi_hub/repository/schema.py`
- `qinzi-hub-internal-platform/src/qinzi_hub/repository/sqlite_conn.py`
- `qinzi-hub-internal-platform/src/qinzi_hub/repository/sqlite_repo.py`
- `qinzi-hub-internal-platform/src/qinzi_hub/repository/storybook_store.py`
- `qinzi-hub-internal-platform/tests/test_auth_security_core.py`
- `qinzi-hub-internal-platform/tests/test_gateway_and_repo.py`
- `scripts/activate_family_release.sh`

## 新增文件

- `play-together-early-learning/backend/PHASE2A_VALIDATION.md`
- `play-together-early-learning/backend/src/early_learning/api/auth_routes.py`
- `play-together-early-learning/backend/src/early_learning/api/learning_routes.py`
- `play-together-early-learning/backend/src/early_learning/quota_gateway.py`
- `play-together-early-learning/backend/tests/auth_test_support.py`
- `play-together-early-learning/backend/tests/test_auth_api_isolation.py`
- `qinzi-hub-internal-platform/src/qinzi_hub/repository/ai_usage_repo.py`
- `qinzi-hub-internal-platform/src/qinzi_hub/repository/auth_repo.py`
- `qinzi-hub-internal-platform/src/qinzi_hub/repository/child_profiles.py`
- `qinzi-hub-internal-platform/src/qinzi_hub/repository/learner_port.py`
- `qinzi-hub-internal-platform/tests/test_auth_and_isolation.py`

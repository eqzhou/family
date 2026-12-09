# qinzi-hub-internal-platform（亲子中台）

> **团队与家庭内部统一聚合底座（Python 包：`qinzi_hub`）**

## 已落地核心深模块

- **`qinzi_hub.gateway`（`LLMGateway` / `OpenAIAdapter`）**：
  - 兼容单密钥（`OPENAI_API_KEY` + `OPENAI_BASE_URL`）与 4 槽位（`OPENAI_API_KEY_1..4`）自动故障转移，日志与接口严格脱敏。
  - 内置模型分级路由（`fast` / `reasoning`）、不可变预算账本 `CostTracker`（按进程估算当日调用费用，`DAILY_BUDGET_USD=0` 表示不限额）与窄异常重试，超预算或离线时优雅降级。
- **`qinzi_hub.repository`（`SQLiteLearnerRepository`）**：
  - 本地 WAL 模式 SQLite 持久化，自动初始化姐姐（6岁 `explorer`）与弟弟（3.5岁 `director`）独立零基础档案、掌握度升降级矩阵、按自然日累计的会话统计及贴纸收藏。
- **`qinzi_hub.safety`（`ChildSafetyGuard`）**：
  - 纯函数防剧透拦截器（前两次尝试严禁提示语泄露标准答案）、儿童不当词过滤与可配置的时长计算（当前学习应用以不限时模式调用）。

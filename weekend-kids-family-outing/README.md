# weekend-kids-family-outing（周末亲子）

> **亲子活动 / 家庭出游研学副驾驶** — 复用 `qinzi-hub` 平台底座（账号会话、租户隔离、AI 网关配额、私有媒体存储与星星罐账本）的家庭出游规划与复盘模块。

## 核心能力（已落地）

- **家庭宝藏去处库**：支持按室内/室外、雨天友好、车程上限、婴儿车友好与关键词筛选管理自家亲子好去处（`/api/weekend-outing/places`）。
- **行前打包模板**：内置并支持自定义露营、公园、展馆等出行打包清单模板，生成计划时自动带入可勾选物品清单（`/api/weekend-outing/packing-templates`）。
- **晴雨双方案 + 自然探索 BINGO**：支持离线确定性引擎与 AI 网关一键生成「晴天 Plan A / 雨天 Plan B」动线建议与适合孩子年龄的自然探索 BINGO 卡片（`/api/weekend-outing/plans/generate`）。
- **出游复盘与跨模块联动**：完成出游打卡（`/api/weekend-outing/plans/{plan_id}/complete`）支持上传私有家庭实拍照片、为参与孩子自动发放星星罐奖励、同步沉淀至「小脚印」成长里程碑，并可一键带入当天回忆跳转「故事窝」生成当晚睡前故事。

## 挂载与独立运行

- **主站统一接入**：已挂载于 `play-together-early-learning/backend`（路由前缀 `/api/weekend-outing/*`），前端入口为 `WeekendOutingView.tsx`（门厅顶部与孩子主页均可直达，且豁免白天学习护眼时间锁）。
- **独立运行（单仓多产品验证）**：

```bash
uv run uvicorn weekend_outing.api.app:create_app --factory --host 0.0.0.0 --port 8023 --workers 1
```

## 测试验证

```bash
TZ=UTC uv run pytest weekend-kids-family-outing/backend/tests -q
```

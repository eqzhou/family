# weekend-kids-family-outing（周末亲子）

> **亲子活动 / 家庭出游研学副驾驶（Python 包：`weekend_outing`）**

## 核心定位

解决“周末带娃去哪玩、晴雨怎么安排、行前怎么打包、玩完怎么留念”的家庭级出游规划工具。数据按 `user_id` 家庭级共享隔离，挂载在 `play-together-early-learning` 主应用下，前端视图为 `WeekendOutingView`（豁免护眼看屏限时）。

## 已实现能力

- **私家宝藏去处库（`outing_places`）**：记录室内外、雨天可用、车程分钟、推车/母婴友好、适龄范围、预约提示、标签与避坑笔记，支持筛选与检索。
- **可复用打包清单模板（`outing_packing_templates`）**：内置玩水/公园/博物馆/露营等模板，支持新增、编辑与删除。
- **晴雨双方案与寻宝 BINGO（`outing_plans`）**：`POST /api/weekend-outing/plans/generate` 读取家庭全部孩子的年龄、兴趣、数学与英语阶段，结合 `LLMGateway` 生成含午睡/用餐缓冲的晴天方案、雨天备选及 6–8 项零屏户外寻宝任务，支持打印 BINGO 卡（`OutingBingoPrint`）。
- **出游复盘闭环**：`POST /api/weekend-outing/plans/{plan_id}/complete` 保存评分、笔记、金句与私密照片，自动为参与孩子写入 `tiny_steps`（小脚印）的 `outing` 里程碑、点亮当日 `family_moments` 户外打卡、发放 `+2 ⭐`，并返回可一键带入 `story_nest`（故事窝）生成晚安故事的 `bedtime_memory_seed`。

## API 路由（前缀 `/api/weekend-outing`）

- `GET/POST /places`、`PATCH/DELETE /places/{place_id}`
- `GET/POST /packing-templates`、`PATCH/DELETE /packing-templates/{template_id}`
- `GET/POST /plans`、`GET/PATCH/DELETE /plans/{plan_id}`
- `POST /plans/generate`：AI / 确定性晴雨双方案与寻宝任务生成
- `POST /plans/{plan_id}/complete`：出游复盘并联动成长册、家庭时光与星星奖励

## 独立运行（单仓多产品验证）

```bash
uv run uvicorn weekend_outing.api.app:create_app --factory --host 0.0.0.0 --port 8030 --workers 1
```

## 测试验证

```bash
TZ=UTC uv run pytest weekend-kids-family-outing/backend/tests -q
```

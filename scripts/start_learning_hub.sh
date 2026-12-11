#!/bin/zsh
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEB_DIR="$REPO_ROOT/play-together-early-learning/web"
PORT="${PORT:-8000}"

revision="$(git -C "$REPO_ROOT" rev-parse HEAD)"
web_dirty="$(git -C "$REPO_ROOT" status --porcelain -- play-together-early-learning/web)"
if [[ "${SKIP_WEB_BUILD:-0}" != 1 ]] && { [[ ! -f "$WEB_DIR/dist/index.html" ]] ||
  [[ ! -f "$WEB_DIR/dist/.build-rev" ]] ||
  [[ "$(cat "$WEB_DIR/dist/.build-rev")" != "$revision" ]] || [[ -n "$web_dirty" ]]; }; then
  echo "[1/2] 构建最新前端静态资源..."
  (cd "$WEB_DIR" && pnpm install --frozen-lockfile && pnpm build)
  printf '%s\n' "$revision" > "$WEB_DIR/dist/.build-rev"
fi

LAN_IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "127.0.0.1")"

echo "============================================================"
echo " 一起玩 · 家庭数学与双语 AI 启蒙工坊已启动"
echo " 本机电脑访问 : http://127.0.0.1:${PORT}"
echo " 家里 iPad/手机: http://${LAN_IP}:${PORT}  (同一 Wi-Fi 下直接打开)"
echo "============================================================"

cd "$REPO_ROOT"
# Single-worker invariant: rate limiter, active mission sessions, and global budget tracker are in-process.
exec uv run uvicorn early_learning.api.app:create_app --factory --host 0.0.0.0 --port "$PORT" --workers 1

#!/bin/zsh
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEB_DIR="$REPO_ROOT/play-together-early-learning/web"
PORT="${PORT:-8000}"

if [[ ! -d "$WEB_DIR/dist" ]]; then
  echo "[1/2] 首次构建前端静态资源..."
  (cd "$WEB_DIR" && pnpm build)
fi

LAN_IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "127.0.0.1")"

echo "============================================================"
echo " 一起玩 · 家庭数学与双语 AI 启蒙工坊已启动"
echo " 本机电脑访问 : http://127.0.0.1:${PORT}"
echo " 家里 iPad/手机: http://${LAN_IP}:${PORT}  (同一 Wi-Fi 下直接打开)"
echo " 默认家长解锁码: 1234"
echo "============================================================"

cd "$REPO_ROOT"
exec uv run uvicorn early_learning.api.app:app --host 0.0.0.0 --port "$PORT"

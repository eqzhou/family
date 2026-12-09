#!/bin/zsh
set -euo pipefail

if [[ -z "${REMOTE_HOST:-}" || -z "${DOMAIN_NAME:-}" ]]; then
  echo "Usage: REMOTE_HOST=your-ssh-host DOMAIN_NAME=learning.example.com $0" >&2
  exit 1
fi

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE_DIR="${REMOTE_DIR:-/opt/family-ai-learning}"
SSH_OPTS=("-o" "BatchMode=yes" "-o" "ConnectTimeout=12")

if [[ -n "${SSH_KNOWN_HOSTS:-}" ]]; then
  SSH_OPTS+=("-o" "UserKnownHostsFile=${SSH_KNOWN_HOSTS}" "-o" "StrictHostKeyChecking=accept-new")
fi

echo "[1/4] Building frontend dist bundle..."
(cd "$REPO_ROOT/play-together-early-learning/web" && pnpm build)

echo "[2/4] Preparing remote directory ${REMOTE_HOST}:${REMOTE_DIR}..."
ssh "${SSH_OPTS[@]}" "$REMOTE_HOST" "sudo -n mkdir -p '$REMOTE_DIR/data' && sudo -n chown -R \$(whoami):\$(whoami) '$REMOTE_DIR'"

echo "[3/4] Syncing source tree and static assets..."
COPYFILE_DISABLE=1 tar -C "$REPO_ROOT" -czf - \
  pyproject.toml \
  uv.lock \
  Dockerfile \
  .dockerignore \
  docker-compose.yml \
  .env.example \
  qinzi-hub-internal-platform/pyproject.toml \
  qinzi-hub-internal-platform/src \
  play-together-early-learning/backend/pyproject.toml \
  play-together-early-learning/backend/src \
  play-together-early-learning/web/dist \
  | ssh "${SSH_OPTS[@]}" "$REMOTE_HOST" "tar -C '$REMOTE_DIR' -xzf -"

REMOTE_HAS_ENV="$(ssh "${SSH_OPTS[@]}" "$REMOTE_HOST" "test -f '$REMOTE_DIR/.env' && echo yes || echo no")"
if [[ "$REMOTE_HAS_ENV" == "no" ]]; then
  echo "[3.5/4] Initializing remote .env (600 permissions)..."
  if [[ -f "$REPO_ROOT/.env" ]]; then
    scp "${SSH_OPTS[@]}" -q "$REPO_ROOT/.env" "${REMOTE_HOST}:${REMOTE_DIR}/.env"
  else
    scp "${SSH_OPTS[@]}" -q "$REPO_ROOT/.env.example" "${REMOTE_HOST}:${REMOTE_DIR}/.env"
  fi
  ssh "${SSH_OPTS[@]}" "$REMOTE_HOST" "
    chmod 600 '$REMOTE_DIR/.env'
    grep -q '^FAMILY_ACCESS_CODE=' '$REMOTE_DIR/.env' || printf '\nFAMILY_ACCESS_CODE=%s\n' \"\$(python3 -c 'import secrets; print(\"fam-\" + secrets.token_hex(3))')\" >> '$REMOTE_DIR/.env'
  "
fi

echo "[4/4] Building Docker image, restarting container, and updating Caddy..."
ssh "${SSH_OPTS[@]}" "$REMOTE_HOST" "
  set -e
  cd '$REMOTE_DIR'
  sudo -n docker build -t family-learning:latest .
  sudo -n docker rm -f family-learning >/dev/null 2>&1 || true
  sudo -n docker run -d \
    --name family-learning \
    --restart unless-stopped \
    -p 127.0.0.1:8010:8000 \
    --env-file '$REMOTE_DIR/.env' \
    -v '$REMOTE_DIR/data:/app/data' \
    --add-host=host.docker.internal:host-gateway \
    family-learning:latest

  if ! grep -q '${DOMAIN_NAME}' /etc/caddy/Caddyfile; then
    sudo -n cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak.\$(date +%Y%m%d%H%M%S)
    printf '\n${DOMAIN_NAME} {\n\tencode zstd gzip\n\treverse_proxy 127.0.0.1:8010\n}\n' | sudo -n tee -a /etc/caddy/Caddyfile >/dev/null
    sudo -n caddy validate --config /etc/caddy/Caddyfile
    sudo -n systemctl reload caddy
  fi
"

echo "Deployed: https://${DOMAIN_NAME}"

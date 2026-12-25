#!/bin/zsh
set -euo pipefail

: "${REMOTE_HOST:?Set REMOTE_HOST to the SSH destination}"
: "${DOMAIN_NAME:?Set DOMAIN_NAME to the public hostname}"
REMOTE_DIR="${REMOTE_DIR:-/opt/family-ai-learning}"
# ssh forwards remote commands through a login shell.
if [[ ! "$REMOTE_DIR" =~ ^/[a-zA-Z0-9_./-]+$ || ! "$DOMAIN_NAME" =~ ^[a-zA-Z0-9.-]+$ ]]; then
  print -u2 "Invalid deployment directory or hostname"
  exit 1
fi
cd "$(dirname "$0")/.."
ssh_opts=(-o BatchMode=yes -o ConnectTimeout=12)
if [[ -n "${SSH_KNOWN_HOSTS:-}" ]]; then
  ssh_opts+=(-o "UserKnownHostsFile=$SSH_KNOWN_HOSTS" -o StrictHostKeyChecking=accept-new)
fi

revision=$(git rev-parse HEAD)
if [[ -n "$(git status --porcelain)" ]]; then revision="$revision-dirty"; fi
release="family-learning:${revision}-$(date +%s)-$$"

(cd play-together-early-learning/web && pnpm build)
# Send a fresh Docker context. Prior bundles, private config and runtime data stay out of it.
COPYFILE_DISABLE=1 tar --format=ustar --no-xattrs --no-acls \
  --exclude __pycache__ --exclude '*.pyc' -czf - \
  Dockerfile .dockerignore pyproject.toml uv.lock \
  qinzi-hub-internal-platform/{pyproject.toml,src} \
  play-together-early-learning/backend/{pyproject.toml,src} \
  story-nest-bedtime-tales/backend/{pyproject.toml,src} \
  tiny-steps-growth-album/backend/{pyproject.toml,src} \
  family-moments-companion/backend/{pyproject.toml,src} \
  weekend-kids-family-outing/backend/{pyproject.toml,src} \
  play-together-early-learning/web/dist \
  | ssh "${ssh_opts[@]}" -- "$REMOTE_HOST" \
    "sudo -n docker build --build-arg APP_UID=\$(id -u) --build-arg APP_GID=\$(id -g) --label org.opencontainers.image.revision='$revision' -t '$release' -"

ssh "${ssh_opts[@]}" -- "$REMOTE_HOST" "
  set -e
  if ! test -d '$REMOTE_DIR'; then
    sudo -n install -d -o \"\$(id -u)\" -g \"\$(id -g)\" '$REMOTE_DIR'
  fi
  mkdir -p '$REMOTE_DIR/data' '$REMOTE_DIR/scripts'
"
# Install the imported helper before replacing the scheduled backup entry point.
for script in backup_verify.py backup_family_db.py; do
  ssh "${ssh_opts[@]}" -- "$REMOTE_HOST" \
    "set -e; cd '$REMOTE_DIR/scripts'; tmp=\$(mktemp .backup.XXXXXXXX); cat > \"\$tmp\"; chmod 755 \"\$tmp\"; mv \"\$tmp\" '$script'" \
    < "scripts/$script"
done
env_present=$(ssh "${ssh_opts[@]}" -- "$REMOTE_HOST" "if test -f '$REMOTE_DIR/.env'; then echo yes; else echo no; fi")
if [[ "$env_present" == no ]]; then
  # Install once, atomically and with mode 600. Supply a random first-login code
  # if the supplied file has no nonblank assignment. Never print it.
  config_source=.env.example
  if [[ -f .env ]]; then config_source=.env; fi
  ssh "${ssh_opts[@]}" -- "$REMOTE_HOST" "
    set -e
    cd '$REMOTE_DIR'
    umask 077
    tmp=\$(mktemp .env.XXXXXXXX)
    trap 'unlink \"\$tmp\"' EXIT
    cat > \"\$tmp\"
    if ! awk -F= '/^FAMILY_ACCESS_CODE=/ {v=substr(\$0,index(\$0,\"=\")+1)} END {exit !(v ~ /[^[:space:]]/)}' \"\$tmp\"; then
      python3 -c 'import secrets; print(\"\\nFAMILY_ACCESS_CODE=\" + secrets.token_urlsafe(18))' >> \"\$tmp\"
    fi
    ln \"\$tmp\" .env
  " < "$config_source"
fi

ssh "${ssh_opts[@]}" -- "$REMOTE_HOST" \
  "python3 - '$REMOTE_DIR/.env'" < scripts/check_public_bootstrap.py

ssh "${ssh_opts[@]}" -- "$REMOTE_HOST" "
  set -e
  if test -f '$REMOTE_DIR/data/family_learning.db'; then
    sudo -n mkdir -p '$REMOTE_DIR/data/backups'
    sudo -n chown -R \"\$(id -u):\$(id -g)\" '$REMOTE_DIR/data/backups'
    python3 '$REMOTE_DIR/scripts/backup_family_db.py' \
      '$REMOTE_DIR/data/family_learning.db' \
      '$REMOTE_DIR/data/backups' \
      --prefix pre-release --retain-days 30 --min-keep 10
  fi
"

ssh "${ssh_opts[@]}" -- "$REMOTE_HOST" \
  "flock -w 120 '$REMOTE_DIR/.deploy.lock' bash -s -- '$REMOTE_DIR' '$DOMAIN_NAME' '$release'" \
  < scripts/activate_family_release.sh
print "Released $revision at https://$DOMAIN_NAME"

#!/usr/bin/env bash
# Runs on the Docker/Caddy host, with the application's deployment lock held.
set -euo pipefail
app_dir=$1
domain=$2
image=$3
name=family-learning
docker_cmd=(sudo -n docker)
probe=
candidate=
previous=
rollback=false

cleanup() {
  local rc=$?
  trap - EXIT
  set +e
  if [[ -n "$probe" ]]; then "${docker_cmd[@]}" rm -fv "$probe" >/dev/null; fi
  if [[ "$rollback" == true ]]; then
    if [[ -n "$candidate" ]]; then "${docker_cmd[@]}" rm -f "$candidate" >/dev/null; fi
    if [[ -n "$previous" ]]; then
      if [[ "$("${docker_cmd[@]}" inspect -f '{{.Name}}' "$previous")" != "/$name" ]]; then
        "${docker_cmd[@]}" rename "$previous" "$name" || exit 1
      fi
      "${docker_cmd[@]}" start "$previous" >/dev/null || exit 1
      echo "Restored the previous container" >&2
    fi
  fi
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

ready() {
  local id=$1
  for ((attempt=0; attempt<30; attempt++)); do
    [[ "$("${docker_cmd[@]}" inspect -f '{{.State.Running}}' "$id")" == true ]] || return 1
    if "${docker_cmd[@]}" exec "$id" python3 -c '
import json, urllib.request
def get(path):
    with urllib.request.urlopen("http://127.0.0.1:8000" + path, timeout=2) as response:
        return json.load(response)
status = get("/api/auth/status")
if get("/api/health").get("ok") is not True or status.get("required") is not True or status.get("authenticated") is not False or not (status.get("hasUsers") is True or status.get("inviteRequired") is True):
    raise SystemExit("Public deployment requires a family passcode")
' >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  echo "Readiness check failed. Verify application health and FAMILY_ACCESS_CODE." >&2
  return 1
}

# Exercise the image and the actual deployment configuration in isolation.
probe=$("${docker_cmd[@]}" run -d --network none --tmpfs /app/data:rw,mode=1777 --cap-drop ALL --security-opt no-new-privileges:true --env-file "$app_dir/.env" "$image")
ready "$probe"
"${docker_cmd[@]}" rm -fv "$probe" >/dev/null
probe=

if ! sudo -n grep -Fqx "$domain {" /etc/caddy/Caddyfile; then
  backup="/etc/caddy/Caddyfile.bak.$(date +%Y%m%d%H%M%S)"
  sudo -n cp /etc/caddy/Caddyfile "$backup"
  printf '\n%s {\n\tencode zstd gzip\n\treverse_proxy 127.0.0.1:8010\n}\n' "$domain" | sudo -n tee -a /etc/caddy/Caddyfile >/dev/null
  if ! sudo -n caddy validate --config /etc/caddy/Caddyfile || ! sudo -n systemctl reload caddy; then
    sudo -n cp "$backup" /etc/caddy/Caddyfile
    exit 1
  fi
fi

# Align persistent data ownership with the non-root container UID/GID before switching releases.
sudo -n chown -R "$(id -u):$(id -g)" "$app_dir/data"

previous=$("${docker_cmd[@]}" ps -aq --filter "name=^/${name}$")
rollback=true
candidate=$("${docker_cmd[@]}" create --restart unless-stopped -p 127.0.0.1:8010:8000 \
  --cap-drop ALL --security-opt no-new-privileges:true \
  --env-file "$app_dir/.env" -v "$app_dir/data:/app/data" \
  --add-host=host.docker.internal:host-gateway "$image")
if [[ -n "$previous" ]]; then
  "${docker_cmd[@]}" tag "$("${docker_cmd[@]}" inspect -f '{{.Image}}' "$previous")" "$name:previous"
  "${docker_cmd[@]}" rename "$previous" "$name-old-$previous"
  "${docker_cmd[@]}" stop "$previous" >/dev/null
fi
"${docker_cmd[@]}" rename "$candidate" "$name"
"${docker_cmd[@]}" start "$candidate" >/dev/null
ready "$candidate"
"${docker_cmd[@]}" tag "$image" "$name:latest"
rollback=false
if [[ -n "$previous" ]]; then "${docker_cmd[@]}" rm "$previous" >/dev/null; fi

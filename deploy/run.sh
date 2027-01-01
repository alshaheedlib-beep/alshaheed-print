#!/usr/bin/env bash
# Build the store image from the GitHub copy and (re)start the container. Data (orders, products, uploads) lives in $DATA and survives every update.
# Updates without downtime: the new version starts next to the old one (same name on the "web" network, so Caddy can reach both),
# and the old one stops only after the new one answers. If the new one never answers, the old one keeps running.
set -euo pipefail
SRC=/opt/alshaheed-print
DATA=/opt/alshaheed-data
NAME=alshaheed-print
PORT=8081
LIMITS=(--memory 256m --cpus 1 --cpu-shares 2048) # cpu-shares: لما السيرفر مضغوط، الموقع بياخد دوره قبل البرامج الثانية

mkdir -p "$DATA/db" "$DATA/uploads"
chown -R 1000:1000 "$DATA"
if [ ! -s "$DATA/admin-password.txt" ]; then
  head -c 24 /dev/urandom | base64 | tr -dc 'a-zA-Z0-9' | head -c 14 > "$DATA/admin-password.txt"
  chmod 600 "$DATA/admin-password.txt"
fi
ENVS=(-e ADMIN_PASSWORD="$(cat "$DATA/admin-password.txt")")

docker build -q -t "$NAME:next" "$SRC" >/dev/null

healthy() { local i; for i in $(seq 1 ${PRINT_HEALTH_TRIES:-45}); do
  docker exec "$1" node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1 && return 0; sleep 2; done; return 1; }

if docker inspect "$NAME" >/dev/null 2>&1 && docker network inspect web >/dev/null 2>&1; then
  NEW="$NAME-new"
  docker rm -f "$NEW" >/dev/null 2>&1 || true
  docker run -d --name "$NEW" --restart unless-stopped "${LIMITS[@]}" --network web --network-alias "$NAME" \
    -v "$DATA":/data "${ENVS[@]}" "$NAME:next" >/dev/null
  if ! healthy "$NEW"; then
    echo "$(date -Is) new version is not answering — the current one keeps running"; docker logs --tail 30 "$NEW" 2>&1 || true
    docker rm -f "$NEW" >/dev/null 2>&1 || true; exit 1
  fi
  docker stop -t 10 "$NAME" >/dev/null 2>&1 || true
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  docker rename "$NEW" "$NAME"
else
  # first install (or no Caddy network yet): plain start, reachable on the server itself only
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  docker run -d --name "$NAME" --restart unless-stopped "${LIMITS[@]}" \
    -p 127.0.0.1:$PORT:3000 -v "$DATA":/data "${ENVS[@]}" "$NAME:next" >/dev/null
  docker network inspect web >/dev/null 2>&1 && docker network connect web "$NAME" 2>/dev/null || true
fi
docker tag "$NAME:next" "$NAME:latest"
docker image prune -f >/dev/null 2>&1 || true

#!/usr/bin/env bash
# Builds WAYORA's images on this computer and deploys them to the server over SSH.
#   bash deploy/deploy.sh ubuntu@SERVER_IP [linux/amd64|linux/arm64] [path/to/ssh_key]
# Requires: deploy/.env.production (node deploy/make-env.mjs --domain ...), Docker, ssh.
# Safe to re-run: the database volume is kept; migrations only add changes.
set -euo pipefail

TARGET=${1:?usage: bash deploy/deploy.sh user@server [platform] [ssh_key]}
PLATFORM=${2:-linux/amd64}
KEY=${3:-}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
ENV_FILE="$ROOT/deploy/.env.production"
SSH=(ssh -o StrictHostKeyChecking=accept-new ${KEY:+-i "$KEY"})
SCP=(scp -o StrictHostKeyChecking=accept-new ${KEY:+-i "$KEY"})

[ -f "$ENV_FILE" ] || { echo "Missing $ENV_FILE. Run: node deploy/make-env.mjs --domain your.domain"; exit 1; }
DOMAIN=$(grep -E '^DOMAIN=' "$ENV_FILE" | cut -d= -f2-)
TAG=$(git -C "$ROOT" rev-parse --short HEAD)
API="wayora-api:$TAG"; MIGRATE="wayora-api-migrate:$TAG"; WEB="wayora-web:$TAG"

echo "==> Building images for $PLATFORM (tag $TAG)"
docker buildx build --platform "$PLATFORM" -f "$ROOT/apps/api/Dockerfile" -t "$API" --load "$ROOT"
docker buildx build --platform "$PLATFORM" -f "$ROOT/apps/api/Dockerfile" --target migrate -t "$MIGRATE" --load "$ROOT"
docker buildx build --platform "$PLATFORM" -f "$ROOT/apps/web/Dockerfile" -t "$WEB" --load "$ROOT"

echo "==> Uploading images to $TARGET"
docker save "$API" "$MIGRATE" "$WEB" | gzip | "${SSH[@]}" "$TARGET" 'gunzip | docker load'

echo "==> Uploading configuration"
"${SSH[@]}" "$TARGET" 'mkdir -p ~/wayora/deploy ~/wayora/docker/mysql/init'
"${SCP[@]}" "$ROOT/deploy/docker-compose.yml" "$ROOT/deploy/Caddyfile" "$TARGET:~/wayora/deploy/"
"${SCP[@]}" "$ROOT/docker/mysql/init/01-wayora.sh" "$TARGET:~/wayora/docker/mysql/init/"
"${SCP[@]}" "$ENV_FILE" "$TARGET:~/wayora/deploy/.env.production"
"${SSH[@]}" "$TARGET" 'chmod 600 ~/wayora/deploy/.env.production'

echo "==> Starting WAYORA"
"${SSH[@]}" "$TARGET" "cd ~/wayora && WAYORA_API_IMAGE=$API WAYORA_API_MIGRATE_IMAGE=$MIGRATE WAYORA_WEB_IMAGE=$WEB \
  docker compose -f deploy/docker-compose.yml --env-file deploy/.env.production up -d --remove-orphans"

echo "==> Waiting for https://$DOMAIN"
for _ in $(seq 1 40); do
  if curl -fsS --max-time 10 "https://$DOMAIN/api/v1/health" >/dev/null 2>&1; then
    echo "WAYORA is live at https://$DOMAIN"
    exit 0
  fi
  sleep 6
done
echo "Not reachable yet. Check: ssh $TARGET 'cd ~/wayora && docker compose -f deploy/docker-compose.yml --env-file deploy/.env.production ps'"
exit 1

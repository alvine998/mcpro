#!/usr/bin/env bash
set -Eeuo pipefail

API_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$API_DIR"

ENV_FILE=".env.production"
COMPOSE_FILE="compose.blue-green.yaml"
STATE_DIR="ops/state"

if [[ ! -f "$ENV_FILE" ]]; then
  printf 'Missing %s. Copy .env.example to .env.production and configure it first.\n' "$ENV_FILE" >&2
  exit 1
fi

if ! command -v docker >/dev/null 2>&1; then
  printf 'Docker is required to deploy.\n' >&2
  exit 1
fi

compose() {
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

if ! compose config --quiet; then
  printf 'Compose configuration is invalid; deployment was not started.\n' >&2
  exit 1
fi

ACTIVE_SLOT="none"
if [[ -f "$STATE_DIR/active-slot" ]]; then
  ACTIVE_SLOT="$(<"$STATE_DIR/active-slot")"
fi

case "$ACTIVE_SLOT" in
  none) TARGET_SLOT=blue ;;
  blue) TARGET_SLOT=green ;;
  green) TARGET_SLOT=blue ;;
  *)
    printf 'Invalid active slot in %s/active-slot: %s\n' "$STATE_DIR" "$ACTIVE_SLOT" >&2
    exit 1
    ;;
esac

DRAIN_SECONDS="${DRAIN_SECONDS:-30}"
if [[ ! "$DRAIN_SECONDS" =~ ^[0-9]+$ ]]; then
  printf 'DRAIN_SECONDS must be a non-negative integer.\n' >&2
  exit 1
fi

wait_healthy() {
  local service="$1"
  local container_id status attempt

  for ((attempt = 0; attempt < 90; attempt++)); do
    container_id="$(compose ps --all -q "$service")"
    if [[ -z "$container_id" ]]; then
      printf '%s has no container.\n' "$service" >&2
      return 1
    fi

    status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$container_id" 2>/dev/null || true)"
    case "$status" in
      healthy) return 0 ;;
      unhealthy|exited|dead)
        printf '%s failed its health check (status: %s).\n' "$service" "$status" >&2
        compose logs --tail=80 "$service" >&2 || true
        return 1
        ;;
    esac
    sleep 2
  done

  printf 'Timed out waiting for %s to become healthy.\n' "$service" >&2
  compose logs --tail=80 "$service" >&2 || true
  return 1
}

mkdir -p "$STATE_DIR"
printf 'Building %s API and web images...\n' "$TARGET_SLOT"
compose build "api-$TARGET_SLOT" "web-$TARGET_SLOT"

printf 'Starting candidate %s services...\n' "$TARGET_SLOT"
compose up -d --no-deps "api-$TARGET_SLOT" "web-$TARGET_SLOT"
wait_healthy "api-$TARGET_SLOT"
wait_healthy "web-$TARGET_SLOT"

case "$TARGET_SLOT" in
  blue) WEB_PORT=3081; API_PORT=4080 ;;
  green) WEB_PORT=3082; API_PORT=4081 ;;
esac

# Nginx integration: the active slot's ports are written to an upstream include file
# (upstreams "mcpro_web" and "mcpro_api"), then Nginx is validated and reloaded.
# Server blocks should use: proxy_pass http://mcpro_web;  /  proxy_pass http://mcpro_api;
# See ops/nginx-mcpro.conf.example. Set NGINX_UPSTREAM_FILE="" to disable.
NGINX_UPSTREAM_FILE="${NGINX_UPSTREAM_FILE-/etc/nginx/conf.d/mcpro-upstream.conf}"
NGINX_TEST_CMD="${NGINX_TEST_CMD:-nginx -t}"
NGINX_RELOAD_CMD="${NGINX_RELOAD_CMD:-systemctl reload nginx}"

if [[ -n "$NGINX_UPSTREAM_FILE" ]]; then
  NGINX_BACKUP=""
  if [[ -f "$NGINX_UPSTREAM_FILE" ]]; then
    NGINX_BACKUP="$STATE_DIR/mcpro-upstream.conf.rollback"
    cp "$NGINX_UPSTREAM_FILE" "$NGINX_BACKUP"
  fi

  nginx_rollback() {
    if [[ -n "$NGINX_BACKUP" ]]; then
      cp "$NGINX_BACKUP" "$NGINX_UPSTREAM_FILE"
    else
      rm -f "$NGINX_UPSTREAM_FILE"
    fi
  }

  cat > "$NGINX_UPSTREAM_FILE" <<EOF
# Managed by ops/deploy-blue-green.sh — active slot: $TARGET_SLOT
upstream mcpro_web { server 127.0.0.1:$WEB_PORT; keepalive 16; }
upstream mcpro_api { server 127.0.0.1:$API_PORT; keepalive 16; }
EOF

  if ! bash -c "$NGINX_TEST_CMD"; then
    nginx_rollback
    printf 'Nginx rejected the new upstreams; restored the previous file. Old slot %s remains active.\n' "$ACTIVE_SLOT" >&2
    exit 1
  fi
  if ! bash -c "$NGINX_RELOAD_CMD"; then
    nginx_rollback
    bash -c "$NGINX_RELOAD_CMD" || true
    printf 'Nginx reload failed; restored the previous upstreams. Old slot %s remains active.\n' "$ACTIVE_SLOT" >&2
    exit 1
  fi
  rm -f "$NGINX_BACKUP"
  printf 'Nginx upstreams now point to slot %s (web 127.0.0.1:%s, api 127.0.0.1:%s).\n' "$TARGET_SLOT" "$WEB_PORT" "$API_PORT"
else
  printf 'Point the external Nginx upstream at 127.0.0.1:%s (web) and 127.0.0.1:%s (api) for slot %s.\n' "$WEB_PORT" "$API_PORT" "$TARGET_SLOT"
fi

printf '%s\n' "$TARGET_SLOT" > "$STATE_DIR/active-slot.tmp"
mv "$STATE_DIR/active-slot.tmp" "$STATE_DIR/active-slot"
printf 'Allowing %s seconds for requests to drain.\n' "$DRAIN_SECONDS"

if [[ "$ACTIVE_SLOT" != none ]]; then
  sleep "$DRAIN_SECONDS"
  compose stop "api-$ACTIVE_SLOT" "web-$ACTIVE_SLOT"
fi

printf 'Blue-green deployment complete: %s is active.\n' "$TARGET_SLOT"

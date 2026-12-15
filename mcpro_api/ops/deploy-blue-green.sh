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

wait_running() {
  local service="$1"
  local container_id status attempt

  for ((attempt = 0; attempt < 30; attempt++)); do
    container_id="$(compose ps --all -q "$service")"
    if [[ -n "$container_id" ]]; then
      status="$(docker inspect --format '{{.State.Status}}' "$container_id" 2>/dev/null || true)"
      [[ "$status" == running ]] && return 0
      [[ "$status" == exited || "$status" == dead ]] && break
    fi
    sleep 1
  done

  printf '%s did not start.\n' "$service" >&2
  compose logs --tail=80 "$service" >&2 || true
  return 1
}

write_routes() {
  local slot="$1"
  local temp_file="$STATE_DIR/active.caddy.tmp"

  cat > "$temp_file" <<EOF
{\$MCPRO_WEB_DOMAIN} {
    encode zstd gzip
    reverse_proxy web-$slot:3000
}

{\$MCPRO_API_DOMAIN} {
    encode zstd gzip
    reverse_proxy api-$slot:4000
}

:8080 {
    reverse_proxy api-$slot:4000 {
        header_up X-Forwarded-Proto https
    }
}

:4080 {
    encode zstd gzip
    reverse_proxy api-$slot:4000 {
        header_up X-Forwarded-Proto https
    }
}

:3081 {
    encode zstd gzip
    reverse_proxy web-$slot:3000
}
EOF
  mv "$temp_file" "$STATE_DIR/active.caddy"
}

mkdir -p "$STATE_DIR"
printf 'Building %s API and web images...\n' "$TARGET_SLOT"
compose build "api-$TARGET_SLOT" "web-$TARGET_SLOT"

printf 'Starting candidate %s services...\n' "$TARGET_SLOT"
compose up -d --no-deps "api-$TARGET_SLOT" "web-$TARGET_SLOT"
wait_healthy "api-$TARGET_SLOT"
wait_healthy "web-$TARGET_SLOT"

PROXY_ID="$(compose ps --all -q proxy)"
PROXY_RUNNING=false
if [[ -n "$PROXY_ID" ]]; then
  PROXY_STATUS="$(docker inspect --format '{{.State.Status}}' "$PROXY_ID" 2>/dev/null || true)"
  [[ "$PROXY_STATUS" == running ]] && PROXY_RUNNING=true
fi

if [[ "$PROXY_RUNNING" == true && ! -f "$STATE_DIR/active.caddy" ]]; then
  printf 'The running proxy has no persisted active routes; refusing to replace its configuration.\n' >&2
  exit 1
fi

PREVIOUS_ROUTES=""
if [[ -f "$STATE_DIR/active.caddy" ]]; then
  PREVIOUS_ROUTES="$STATE_DIR/active.caddy.rollback"
  cp "$STATE_DIR/active.caddy" "$PREVIOUS_ROUTES"
fi
write_routes "$TARGET_SLOT"

if [[ "$PROXY_RUNNING" == true ]]; then
  if ! compose exec -T proxy caddy validate --config /etc/caddy/Caddyfile; then
    mv "$PREVIOUS_ROUTES" "$STATE_DIR/active.caddy"
    printf 'Caddy rejected the new routes; the previous configuration was restored.\n' >&2
    exit 1
  fi
  if ! compose exec -T proxy caddy reload --config /etc/caddy/Caddyfile; then
    mv "$PREVIOUS_ROUTES" "$STATE_DIR/active.caddy"
    compose exec -T proxy caddy reload --config /etc/caddy/Caddyfile || true
    printf 'Caddy could not reload; the previous routes were restored.\n' >&2
    exit 1
  fi
else
  compose run --rm --no-deps proxy caddy validate --config /etc/caddy/Caddyfile
  compose up -d proxy
  wait_running proxy
fi

printf '%s\n' "$TARGET_SLOT" > "$STATE_DIR/active-slot.tmp"
mv "$STATE_DIR/active-slot.tmp" "$STATE_DIR/active-slot"
if [[ -n "$PREVIOUS_ROUTES" ]]; then
  rm -f "$PREVIOUS_ROUTES"
fi
printf 'Traffic now uses %s. Allowing %s seconds for requests to drain.\n' "$TARGET_SLOT" "$DRAIN_SECONDS"

if [[ "$ACTIVE_SLOT" != none ]]; then
  sleep "$DRAIN_SECONDS"
  compose stop "api-$ACTIVE_SLOT" "web-$ACTIVE_SLOT"
fi

printf 'Blue-green deployment complete: %s is active.\n' "$TARGET_SLOT"

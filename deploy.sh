#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# deploy.sh — Deploy mcpro_api and mcpro_web using Docker Compose blue-green.
#
#   ./deploy.sh                  # run DB migrate & seed, then deploy (blue-green)
#   ./deploy.sh --skip-migrate   # deploy without running DB migrate & seed
#   ./deploy.sh --drain 60       # wait 60s before stopping previous slot
#   ./deploy.sh --check          # validate environment and compose config only
#   ./deploy.sh --status         # show active slot and container status
#
# Prerequisites:
#   - Docker and Docker Compose v2 installed
#   - mcpro_api/.env.production configured (see mcpro_api/.env.example)
# ---------------------------------------------------------------------------
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
API_DIR="$ROOT_DIR/mcpro_api"
WEB_DIR="$ROOT_DIR/mcpro_web"
ENV_FILE="$API_DIR/.env.production"
COMPOSE_FILE="$API_DIR/compose.blue-green.yaml"
BLUE_GREEN_SCRIPT="$API_DIR/ops/deploy-blue-green.sh"
STATE_FILE="$API_DIR/ops/state/active-slot"

RUN_MIGRATE=true
CHECK_ONLY=false
SHOW_STATUS=false
DRAIN_SECONDS="${DRAIN_SECONDS:-30}"

if [[ -t 1 ]]; then
  GREEN=$'\033[1;32m'; YELLOW=$'\033[1;33m'; RED=$'\033[1;31m'; BLUE=$'\033[1;34m'; RESET=$'\033[0m'
else
  GREEN=''; YELLOW=''; RED=''; BLUE=''; RESET=''
fi

log()  { printf '%s[deploy]%s %s\n' "$BLUE" "$RESET" "$*"; }
ok()   { printf '%s[deploy]%s %s\n' "$GREEN" "$RESET" "$*"; }
warn() { printf '%s[deploy]%s %s\n' "$YELLOW" "$RESET" "$*"; }
err()  { printf '%s[deploy]%s %s\n' "$RED" "$RESET" "$*" >&2; }

usage() {
  cat <<'EOF'
Usage: ./deploy.sh [options]

Deploy mcpro_api and mcpro_web via blue-green Docker Compose.

Options:
  --migrate          Run database migrations and seed before deploying (default)
  --skip-migrate     Skip database migrations and seed before deploying
  --drain <seconds>  Drain period before stopping old slot (default: 30)
  --check            Validate prerequisites and compose config, then exit
  --status           Show active blue-green slot and service status
  -h, --help         Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --migrate)
      RUN_MIGRATE=true
      shift
      ;;
    --skip-migrate)
      RUN_MIGRATE=false
      shift
      ;;
    --drain)
      if [[ $# -lt 2 || ! "$2" =~ ^[0-9]+$ ]]; then
        err "--drain requires a non-negative integer."
        exit 1
      fi
      DRAIN_SECONDS="$2"
      shift 2
      ;;
    --check)
      CHECK_ONLY=true
      shift
      ;;
    --status)
      SHOW_STATUS=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      err "Unknown option: $1"
      usage
      exit 1
      ;;
  esac
done

compose() {
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

check_prerequisites() {
  if [[ ! -d "$API_DIR" || ! -f "$API_DIR/Dockerfile" ]]; then
    err "Missing mcpro_api directory or Dockerfile at $API_DIR"
    exit 1
  fi

  if [[ ! -d "$WEB_DIR" || ! -f "$WEB_DIR/Dockerfile" ]]; then
    err "Missing mcpro_web directory or Dockerfile at $WEB_DIR"
    exit 1
  fi

  if [[ ! -f "$COMPOSE_FILE" || ! -x "$BLUE_GREEN_SCRIPT" ]]; then
    err "Missing blue-green deployment files in $API_DIR"
    exit 1
  fi

  if ! command -v docker >/dev/null 2>&1; then
    err "Docker is required to deploy."
    exit 1
  fi

  if ! docker compose version >/dev/null 2>&1; then
    err "Docker Compose v2 is required to deploy."
    exit 1
  fi

  if [[ ! -f "$ENV_FILE" ]]; then
    err "Missing $ENV_FILE. Copy mcpro_api/.env.example to mcpro_api/.env.production and configure it first."
    exit 1
  fi

  if ! compose config --quiet; then
    err "Docker Compose configuration is invalid. Check $ENV_FILE."
    exit 1
  fi
}

show_status() {
  local active_slot="none"
  if [[ -f "$STATE_FILE" ]]; then
    active_slot="$(<"$STATE_FILE")"
  fi
  log "Active slot: $active_slot"
  compose ps
}

check_prerequisites

if [[ "$SHOW_STATUS" == true ]]; then
  show_status
  exit 0
fi

if [[ "$CHECK_ONLY" == true ]]; then
  ok "All prerequisites and compose configuration are valid."
  exit 0
fi

if [[ "$RUN_MIGRATE" == true ]]; then
  log "Running database migrations and seed for mcpro_api..."
  compose --profile tools run --rm migrate
  ok "Migrations and seed completed."
fi

log "Starting blue-green deployment for mcpro_api and mcpro_web (drain: ${DRAIN_SECONDS}s)..."
DRAIN_SECONDS="$DRAIN_SECONDS" bash "$BLUE_GREEN_SCRIPT"

ok "Deployment finished for mcpro_api and mcpro_web."

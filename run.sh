#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# run.sh — Start both Midland Build Tracker services for local development.
#
#   ./run.sh                 # start API + Web with their default dev commands
#   API_CMD="npm start" ./run.sh      # override how the API is launched
#   WEB_CMD="npm run dev -- -p 3001" ./run.sh  # override the Web command
#
# The API folder currently only contains TODO_API.md (no runnable code yet),
# so it is skipped with a notice until a package.json exists. Once the backend
# is scaffolded, this same script will start it automatically.
#
# Press Ctrl+C to stop both services.
# ---------------------------------------------------------------------------
set -uo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
API_DIR="$ROOT_DIR/mcpro_api"
WEB_DIR="$ROOT_DIR/mcpro_web"

# Commands can be overridden from the environment.
API_CMD="${API_CMD:-npm run dev}"
WEB_CMD="${WEB_CMD:-npm run dev}"

PIDS=()

# ANSI colors (disabled when output is not a terminal).
if [[ -t 1 ]]; then
  GREEN=$'\033[1;32m'; YELLOW=$'\033[1;33m'; RED=$'\033[1;31m'; RESET=$'\033[0m'
else
  GREEN=''; YELLOW=''; RED=''; RESET=''
fi

stop_all() {
  for pid in "${PIDS[@]}"; do
    # Stop descendants (npm spawns node) before the parent so nothing lingers.
    local children
    children="$(pgrep -P "$pid" 2>/dev/null || true)"
    for child in $children; do kill "$child" 2>/dev/null || true; done
    kill "$pid" 2>/dev/null || true
  done
  wait 2>/dev/null || true
}

trap 'stop_all' EXIT
trap 'exit 130' INT   # Ctrl+C
trap 'exit 143' TERM  # kill/terminate

start_service() {
  local name="$1" dir="$2" cmd="$3"

  if [[ ! -f "$dir/package.json" ]]; then
    printf '%s[%s] skipped — no package.json in %s (not scaffolded yet)%s\n' \
      "$YELLOW" "$name" "$dir" "$RESET"
    return
  fi

  if ! command -v npm >/dev/null 2>&1; then
    printf '%s[%s] npm not found on PATH — cannot start%s\n' "$RED" "$name" "$RESET"
    return
  fi

  printf '%s[%s] starting → %s  (in %s)%s\n' "$GREEN" "$name" "$cmd" "$dir" "$RESET"

  # Process substitution keeps "$!" as the service PID while prefixing output.
  (
    cd "$dir" || exit 1
    exec bash -c "$cmd"
  ) > >(while IFS= read -r line; do printf '[%s] %s\n' "$name" "$line"; done) 2>&1 &
  PIDS+=("$!")
}

printf 'Starting Midland Build Tracker dev services...\n\n'
start_service "api" "$API_DIR" "$API_CMD"
start_service "web" "$WEB_DIR" "$WEB_CMD"

if [[ ${#PIDS[@]} -eq 0 ]]; then
  printf '%sNo services could be started.%s\n' "$RED" "$RESET"
  exit 1
fi

printf '\nServices running (PIDs: %s). Press Ctrl+C to stop.\n' "${PIDS[*]}"
wait

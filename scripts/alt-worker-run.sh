#!/bin/sh
# QUAL-09 (D-15): launchd entry point for the alt-text worker.
# Usage: alt-worker-run.sh <bun-path> <env-file>   (cwd = the worker clone)
# The worker runs with --quiet: an idle run (up to date, no photos to process)
# logs nothing. Skips and rollbacks are logged.
#
# Before each run the clone fast-forwards to origin/main so it never runs
# unmerged code. Dependencies are reinstalled only when bun.lock or
# package.json changed, always through Safe Chain (never bypassed). Any
# failure rolls the clone back to the previous commit and the worker still
# runs on the old code. Env values are never printed.

set -u

BUN="${1:?bun path required}"
ENV_FILE="${2:?env file required}"
SAFE_CHAIN="${ALT_SAFE_CHAIN:-$HOME/.safe-chain/bin/safe-chain}"
PLACEHOLDER_DB="postgresql://user:password@localhost:5432/db"
# launchd never starts a second run while one is going, so a stalled fetch
# (half-open connection, captive portal, sleep/wake) would block every later
# run. Git has no HTTP timeout by default: abort a fetch that moves under
# 1 KB/s for this many seconds. The clone's origin is HTTPS.
FETCH_STALL_SECONDS="${ALT_FETCH_STALL_SECONDS:-30}"

log() {
  printf '%s alt-worker-run: %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1"
}

rollback() {
  git reset --hard --quiet "$1"
}

update() {
  if [ -n "$(git status --porcelain)" ]; then
    log "working tree has changes, update skipped"
    return 0
  fi
  if [ "$(git rev-parse --abbrev-ref HEAD 2>/dev/null)" != "main" ]; then
    log "not on main, update skipped"
    return 0
  fi
  if ! git -c http.lowSpeedLimit=1000 -c "http.lowSpeedTime=$FETCH_STALL_SECONDS" fetch --quiet origin main; then
    log "fetch failed, update skipped"
    return 0
  fi

  old="$(git rev-parse HEAD)"
  new="$(git rev-parse origin/main)"
  if [ "$old" = "$new" ]; then
    return 0
  fi

  if ! git merge --ff-only --quiet origin/main; then
    log "not a fast-forward, update skipped"
    return 0
  fi

  changed="$(git diff --name-only "$old" HEAD)"
  if printf '%s\n' "$changed" | grep -qE '^(bun\.lock|package\.json)$'; then
    if [ ! -x "$SAFE_CHAIN" ]; then
      rollback "$old"
      log "Safe Chain not found, update rolled back"
      return 0
    fi
    if ! DIRECT_DATABASE_URL="$PLACEHOLDER_DB" "$SAFE_CHAIN" "$BUN" install --frozen-lockfile; then
      rollback "$old"
      DIRECT_DATABASE_URL="$PLACEHOLDER_DB" "$SAFE_CHAIN" "$BUN" install --frozen-lockfile || true
      log "install failed, update rolled back"
      return 0
    fi
  elif printf '%s\n' "$changed" | grep -qx 'prisma/schema.prisma'; then
    if ! DIRECT_DATABASE_URL="$PLACEHOLDER_DB" "$BUN" x prisma generate; then
      rollback "$old"
      # generated/ is gitignored, so the reset leaves a partial new client: rebuild the old one.
      DIRECT_DATABASE_URL="$PLACEHOLDER_DB" "$BUN" x prisma generate || true
      log "prisma generate failed, update rolled back"
      return 0
    fi
  fi

  log "updated $(git rev-parse --short "$old") -> $(git rev-parse --short HEAD)"
}

update

exec "$BUN" --env-file="$ENV_FILE" run scripts/alt-text-worker.ts --quiet

#!/usr/bin/env bash
# Run the whole nag loop locally with a simulated puck. No hardware, no accounts, no network needed.
# usage: scripts/demo.sh        (needs: node >= 24, pnpm; installs nag-backend deps if missing)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${PORT:-8787}"
DB="$(mktemp -d)/demo.db"
[ -d "$ROOT/nag-backend/node_modules" ] || (cd "$ROOT/nag-backend" && pnpm install --frozen-lockfile)
(cd "$ROOT/nag-backend" && PORT="$PORT" NAG_DB_PATH="$DB" NAG_TICK_MS=1000 pnpm exec tsx src/server.ts) &
BACKEND=$!
trap 'kill $BACKEND 2>/dev/null || true' EXIT
for _ in $(seq 1 40); do curl -sf "http://localhost:$PORT/healthz" >/dev/null && break; sleep 0.5; done
NAG_URL="http://localhost:$PORT" node "$ROOT/scripts/demo.ts"

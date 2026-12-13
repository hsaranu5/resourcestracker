#!/usr/bin/env bash
# Browser checks for the smoothness plan.
#
#   e2e/run.sh https://checkpointkc.com      the live site, or a Vercel preview URL
#   e2e/run.sh local                         build the client and check it against
#                                            the frozen list (no database, no network)
#   e2e/run.sh local --only "A1b" "Q0"       only the checks whose name holds a word
#
# Usage POSTs are always aborted, so a run never adds to the site's statistics.
# E2E_THROTTLE=0 turns the slow-phone throttling off while writing a check.
set -euo pipefail

if [ $# -lt 1 ]; then
  sed -n '2,10p' "$0"; exit 2
fi

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(dirname "$HERE")"
TARGET="$1"; shift
VENV="${E2E_VENV:-$HOME/.cache/checkpointkc-e2e/venv}"
PORT="${E2E_PORT:-4311}"

if [ ! -x "$VENV/bin/python" ]; then
  mkdir -p "$(dirname "$VENV")"
  if command -v uv >/dev/null 2>&1; then
    uv venv -q "$VENV" && uv pip install -q --python "$VENV/bin/python" -r "$HERE/requirements.txt"
  else
    python3 -m venv "$VENV" && "$VENV/bin/pip" install -q -r "$HERE/requirements.txt"
  fi
  # WebKit too: one check (B1f) counts list requests in Safari's engine.
  "$VENV/bin/playwright" install chromium webkit
fi

# Once, before anything changes: the sizes B5 and E1 compare against.
if [ ! -f "$HERE/baseline.json" ]; then
  (cd "$ROOT/client" && CI=false npm run build >/dev/null)
  "$VENV/bin/python" "$HERE/baseline.py" "${E2E_BASELINE_URL:-https://checkpointkc.com}"
fi

if [ "$TARGET" = "local" ]; then
  # REACT_APP_USAGE_DEV=1: tracking is off on localhost otherwise (usage.js),
  # and the usage checks read what the page tries to send (it is aborted).
  if [ "${E2E_SKIP_BUILD:-0}" != "1" ]; then
    (cd "$ROOT/client" && CI=false REACT_APP_USAGE_DEV=1 npm run build >/dev/null)
  fi
  node "$HERE/serve.js" "$PORT" >/dev/null 2>&1 &
  SERVER=$!
  trap 'kill "$SERVER" 2>/dev/null || true' EXIT
  for _ in $(seq 1 50); do
    curl -fsS -o /dev/null "http://127.0.0.1:$PORT/" 2>/dev/null && break
    sleep 0.1
  done
  TARGET="http://127.0.0.1:$PORT"
fi

E2E_BASE_URL="$TARGET" "$VENV/bin/python" "$HERE/suite.py" "$@"

#!/usr/bin/env bash
# Run the Playwright E2E battery (Quality REQ-E2E) against a stack started for
# it alone. The specs delete every session and replace the preset store, so
# they must never reach the demo or any server whose data matters.
#
# With E2E_BASE_URL set, the battery runs against that server as given.
# Without it, this script builds the image, starts a throwaway container on a
# free local port with no volume, runs the battery, and removes the container.
# Extra arguments go to `playwright test` (e.g. --project=desktop, -g 'rename').
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"

run_playwright() {
  cd "$root/frontend"
  npx playwright test "$@"
}

if [[ -n "${E2E_BASE_URL:-}" ]]; then
  run_playwright "$@"
  exit
fi

tag="web-terminal:e2e-$$"
name="web-terminal-e2e-$$"
cleanup() {
  local rc=$?
  if [[ $rc -ne 0 ]]; then
    echo "--- server log (last 200 lines) ---"
    docker logs --tail 200 "$name" 2>&1 || true
  fi
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker rmi -f "$tag" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker build -q -t "$tag" "$root" >/dev/null
docker run -d --name "$name" -p 127.0.0.1::8080 -e PORT=8080 \
  -e PRESET_FILE=/data/presets.json "$tag" >/dev/null
port="$(docker port "$name" 8080/tcp | head -n1 | sed 's/.*://')"
export E2E_BASE_URL="http://127.0.0.1:${port}"

for _ in $(seq 1 50); do
  if curl -fsS "$E2E_BASE_URL/healthz" >/dev/null 2>&1; then
    break
  fi
  sleep 0.2
done
curl -fsS "$E2E_BASE_URL/healthz" >/dev/null

echo "E2E battery against a throwaway container at $E2E_BASE_URL"
run_playwright "$@"

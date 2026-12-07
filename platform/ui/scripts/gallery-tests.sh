#!/usr/bin/env bash
# Run the gallery's browser tests in the pinned Playwright image, so the
# screenshots match on every machine. Builds the gallery first when needed.
#   scripts/gallery-tests.sh                       run all
#   scripts/gallery-tests.sh --update-snapshots    accept new screenshots
#   GALLERY_SKIP_BUILD=1 scripts/gallery-tests.sh  reuse gallery/out
set -euo pipefail
ui_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
repo_root="$(cd "$ui_root/../.." && pwd)"
image="mcr.microsoft.com/playwright:v1.65.1-noble"

cd "$ui_root"
if [[ -z "${GALLERY_SKIP_BUILD:-}" || ! -d gallery/out ]]; then
  (cd gallery && NEXT_TELEMETRY_DISABLED=1 ../node_modules/.bin/next build)
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "gallery tests: docker is required for comparable screenshots" >&2
  exit 1
fi

docker run --rm --init --ipc=host \
  --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e CI="${CI:-}" \
  -v "$repo_root:$repo_root" -w "$ui_root" \
  "$image" node_modules/.bin/playwright test "$@"

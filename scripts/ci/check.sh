#!/usr/bin/env bash
set -euo pipefail

lane=${1:-all}
case "$lane" in
  all|workspace|runtime) ;;
  *) echo "Usage: $0 [all|workspace|runtime]" >&2; exit 2 ;;
esac

source scripts/ci/timing.sh

if [[ -n ${GITHUB_STEP_SUMMARY:-} ]]; then
  printf '### %s validation\n\n| Phase | Elapsed | Exit |\n| --- | ---: | ---: |\n' "$lane" >> "$GITHUB_STEP_SUMMARY"
fi
phase 'Frozen install' pnpm install --frozen-lockfile

if [[ $lane != runtime ]]; then
  phase 'Routing tests' python3 -B scripts/ci/test-plan.py
  # typecheck generates registries before any other host check consumes them.
  phase 'Registry and types' pnpm typecheck
  phase 'Production licenses' node scripts/ci/licenses.mjs
  phase 'Lint' pnpm lint
  phase 'Workspace units' pnpm test:unit
  phase 'Design tokens' node platform/ui/scripts/check-design-tokens.mjs
  phase 'Migration drift' pnpm db:drift
  phase 'Gallery build and browser tests' pnpm --filter @platform/ui test:gallery
fi
if [[ $lane != workspace ]]; then
  phase 'Production stack' scripts/ci/stack.sh
fi

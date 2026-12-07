#!/usr/bin/env bash
# Prepare one candidate shared by the clean runner's two acceptance journeys.
set -euo pipefail
python3 installer/test-config.py
assets="$RUNNER_TEMP/courses-installer-candidate"
mkdir -p "$assets"
previous=$(gh release list --repo TrickTicAI/courses --exclude-drafts --limit 1 --json tagName --jq '.[0].tagName // empty')
[[ -n $previous ]] || { echo 'A private release is required for the previous-tag upgrade test.' >&2; exit 1; }
kit=installer
if [[ $previous == "v$(cat installer/VERSION)" ]]; then
  # A tooling PR need not bump VERSION. Give this ephemeral CI candidate a distinct identity.
  mkdir "$assets/kit"
  cp installer/{courses,offsite.py,release.py,compose.yaml,plain.yaml,https.yaml,VERSION} "$assets/kit/"
  kit="$assets/kit"
  base=${previous#v}
  printf '%s-ci.%s\n' "${base%%-*}" "$GITHUB_RUN_ID" > "$kit/VERSION"
fi
deploy/release/test-bundle.sh "$(pwd)" "$kit" "$assets"
printf 'PREVIOUS_TAG=%s\n' "$previous" >> "$GITHUB_ENV"

#!/usr/bin/env bash
# Confirm the exact GHCR package is private and linked to this repository before any upload.
set -euo pipefail
repo=TrickTicAI/courses
image=ghcr.io/trickticai/courses
out=$(realpath "${1:?artifact directory}")
[[ $(gh api "repos/$repo" --jq .visibility) == private ]]
package=$(gh api "orgs/${repo%%/*}/packages/container/${repo#*/}" --jq '[.visibility,.repository.full_name]|@tsv')
[[ $package == "$(printf 'private\t%s' "$repo")" ]] || { echo 'Cannot verify private linked GHCR package.' >&2; exit 1; }
v=$(cat installer/VERSION)
# Auth is job-local; never persist a token in the operator's ordinary Docker config.
cfg=$(mktemp -d)
trap 'rm -rf -- "$cfg"' EXIT
export DOCKER_CONFIG="$cfg"
printf '%s' "$GH_TOKEN" | docker login ghcr.io --username "$GITHUB_ACTOR" --password-stdin
deploy/release/copy-oci.sh "$out" "$image:$v"

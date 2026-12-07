#!/usr/bin/env bash
# Public release only: copy the built OCI index (both platforms, SBOM and provenance) to the
# repository's public GHCR package. Refuses unless the repository itself is public.
set -euo pipefail
repo=${GITHUB_REPOSITORY:?run from the public release workflow}
out=$(realpath "${1:?artifact directory}")
[[ $(gh api "repos/$repo" --jq .visibility) == public ]] || { echo 'Public repository required.' >&2; exit 1; }
image="ghcr.io/${repo,,}"
v=$(cat installer/VERSION)
# Auth is job-local; never persist a token in the runner's ordinary Docker config.
cfg=$(mktemp -d)
trap 'rm -rf -- "$cfg"' EXIT
export DOCKER_CONFIG="$cfg"
printf '%s' "$GH_TOKEN" | docker login ghcr.io --username "$GITHUB_ACTOR" --password-stdin
deploy/release/copy-oci.sh "$out" "$image:$v"
printf '%s\n' "$image" > "$out/registry.image"

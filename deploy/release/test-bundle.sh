#!/usr/bin/env bash
# Native pre-release bundle for lifecycle tests. Release builds use build.sh for both platforms.
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
source_tree=${1:?source checkout}
kit=${2:?installer directory}
out=${3:?output directory}
mkdir -p "$out"
tag="courses-installer-test:$(openssl rand -hex 8)"
trap 'docker image rm "$tag" >/dev/null 2>&1 || true' EXIT
docker build --label "org.opencontainers.image.revision=$(git -C "$source_tree" rev-parse HEAD)" --quiet -f "$source_tree/docker/Dockerfile" -t "$tag" "$source_tree" >/dev/null
arch=$(docker version --format '{{.Server.Arch}}')
docker image inspect "$tag" -f '{{.Id}}' > "$out/image-$arch.id"
docker save "$(cat "$out/image-$arch.id")" | gzip -1 > "$out/runtime-$arch.tar.gz"
python3 "$root/deploy/release/manifest.py" "$out" "$arch" --kit "$kit"

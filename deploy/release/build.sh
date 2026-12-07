#!/usr/bin/env bash
# The OCI archive contains both platforms plus BuildKit's SBOM and provenance.
set -euo pipefail
out=$(realpath "${1:?absolute output directory}")
builder="courses-release-$(openssl rand -hex 6)"
docker buildx create --name "$builder" --driver docker-container >/dev/null
trap 'docker buildx rm "$builder" >/dev/null' EXIT
docker buildx build --builder "$builder" --platform linux/amd64,linux/arm64 \
  --provenance=mode=max --sbom=true -f docker/Dockerfile \
  --output "type=oci,dest=$out/courses.oci.tar" .
python3 deploy/release/split-oci.py "$out"
python3 deploy/release/manifest.py "$out" amd64 arm64

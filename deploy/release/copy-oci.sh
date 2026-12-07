#!/usr/bin/env bash
# Copy an already-built OCI index without rebuilding or flattening its attestations.
set -euo pipefail
out=${1:?release directory}
image=${2:?registry image reference}
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
tool=go-containerregistry_Linux_x86_64.tar.gz
curl --fail --silent --show-error --location --output "$scratch/$tool" \
  "https://github.com/google/go-containerregistry/releases/download/v0.22.1/$tool"
(cd "$scratch" && echo "0ab7a1d6932a213aed964ce97666c3077fe691c8606413674a8b3e0b9ec4cda0  $tool" | sha256sum -c >&2 && tar -xzf "$tool" crane)
layout="$scratch/layout"
mkdir "$layout"
tar -xf "$out/courses.oci.tar" -C "$layout"
python3 - "$layout" <<'PY'
import json
import sys
from pathlib import Path

layout = Path(sys.argv[1])
index = layout / 'index.json'
descriptors = json.loads(index.read_bytes())['manifests']
if len(descriptors) == 1 and 'index' in descriptors[0]['mediaType']:
    algorithm, value = descriptors[0]['digest'].split(':')
    index.write_bytes((layout / 'blobs' / algorithm / value).read_bytes())
PY
"$scratch/crane" push --index --image-refs "$scratch/reference" "$layout" "$image" >/dev/null
cut -d@ -f2 "$scratch/reference" > "$out/registry.digest"

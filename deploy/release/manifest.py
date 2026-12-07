#!/usr/bin/env python3
"""Package the installer and pin each platform's pre-built image and metadata."""

import argparse
import json
import os
import sys
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(root / "installer"))
from release import BOOTSTRAP, KIT, VERSION, digest

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("out", type=Path)
p.add_argument("architecture", choices=["amd64", "arm64"], nargs="+")
p.add_argument("--kit", type=Path, default=root / "installer")
p.add_argument("--registry-digest")
p.add_argument("--keyless-attestation", action="store_true")
a = p.parse_args()
os.umask(0o077)
v = (a.kit / "VERSION").read_text().strip()
if not VERSION.fullmatch(v):
    sys.exit("Invalid release version")
with zipfile.ZipFile(a.out / BOOTSTRAP, "w") as bootstrap:
    for name in ("__main__.py", *KIT, *(["offsite.py"] if (a.kit / "offsite.py").exists() else [])):
        source = "courses" if name == "__main__.py" else name
        entry = zipfile.ZipInfo(name)
        bootstrap.writestr(entry, (a.kit / source).read_bytes(), compress_type=zipfile.ZIP_DEFLATED)
images = {arch: (a.out / f"image-{arch}.id").read_text().strip() for arch in a.architecture}
# Platform manifest digests (split-oci.py): the image's name in Docker's containerd image store.
manifests = {
    arch: (a.out / f"manifest-{arch}.id").read_text().strip()
    for arch in a.architecture
    if (a.out / f"manifest-{arch}.id").exists()
}
files = [
    BOOTSTRAP,
    *(f"runtime-{arch}.tar.gz" for arch in images),
    *[f.name for f in a.out.glob("*.oci.tar")],
]
(a.out / "manifest.json").write_text(
    json.dumps(
        {
            "version": v,
            "images": images,
            **({"image_manifests": manifests} if manifests else {}),
            "registry_digest": a.registry_digest,
            "keyless_attestation": a.keyless_attestation,
            "sha256": {name: digest(a.out / name) for name in files},
        },
        indent=2,
    )
    + "\n"
)
print(digest(a.out / "manifest.json"))

#!/usr/bin/env python3
"""Extract Docker-loadable, single-platform OCI archives and verify the attached predicates."""

import json
import sys
import tarfile
from io import BytesIO
from pathlib import Path

out = Path(sys.argv[1])
with tarfile.open(out / "courses.oci.tar", "r:") as src:

    def blob(desc):
        return "blobs/" + desc["digest"].replace(":", "/")

    def read(name):
        return json.load(src.extractfile(name))

    def add_json(dst, name, data):
        raw = json.dumps(data).encode()
        header = tarfile.TarInfo(name)
        header.size = len(raw)
        dst.addfile(header, BytesIO(raw))

    index = read("index.json")
    manifests = index["manifests"]
    # Some exporters wrap the multi-platform index in a named OCI descriptor.
    if len(manifests) == 1 and "index" in manifests[0]["mediaType"]:
        manifests = read(blob(manifests[0]))["manifests"]
    for arch in ("amd64", "arm64"):
        (image,) = (
            d
            for d in manifests
            if d.get("platform", {}).get("architecture") == arch
            and d["platform"].get("os") == "linux"
        )
        attested = [
            d
            for d in manifests
            if d.get("annotations", {}).get("vnd.docker.reference.digest") == image["digest"]
        ]
        types = {
            read(blob(layer))["predicateType"]
            for a in attested
            for layer in read(blob(a))["layers"]
        }
        if not any("spdx" in t.lower() for t in types) or not any(
            "slsa.dev/provenance/" in t for t in types
        ):
            sys.exit(f"{arch} is missing SBOM or provenance")
        contents = read(blob(image))
        with tarfile.open(out / f"runtime-{arch}.tar.gz", "w:gz", compresslevel=1) as dst:
            add_json(dst, "oci-layout", {"imageLayoutVersion": "1.0.0"})
            add_json(dst, "index.json", dict(index, manifests=[image]))
            for desc in [image, contents["config"], *contents["layers"]]:
                name = blob(desc)
                dst.addfile(src.getmember(name), src.extractfile(name))
            # Classic Docker engines read this compatibility manifest.
            add_json(
                dst,
                "manifest.json",
                [
                    {
                        "Config": blob(contents["config"]),
                        "RepoTags": [],
                        "Layers": [blob(d) for d in contents["layers"]],
                    }
                ],
            )
        (out / f"image-{arch}.id").write_text(contents["config"]["digest"] + "\n")
        # The containerd image store names the loaded image by this digest instead.
        (out / f"manifest-{arch}.id").write_text(image["digest"] + "\n")

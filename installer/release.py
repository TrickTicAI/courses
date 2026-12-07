"""Acquire verified release assets using the private repository as the trust root."""

import hashlib
import json
import os
import re
import shutil
import subprocess as sp
import tempfile
import zipfile

REPO = "TrickTicAI/courses"
VERSION = re.compile(r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[a-z0-9]+(?:\.[a-z0-9]+)*)?")
BOOTSTRAP = "courses-installer.pyz"
KIT = ("courses", "release.py", "compose.yaml", "plain.yaml", "https.yaml", "VERSION")


def digest(path):
    sha = hashlib.sha256()
    with path.open("rb") as file:
        for block in iter(lambda: file.read(1024 * 1024), b""):
            sha.update(block)
    return sha.hexdigest()


def atomic(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        f.write(data)
    os.replace(f.name, path)


def api(path):
    return json.loads(sp.check_output(["gh", "api", f"repos/{REPO}/{path}"]))


def manifest_digest(version):
    ref = api(f"git/ref/tags/v{version}")["object"]
    if ref["type"] == "tag":
        tag = api(f"git/tags/{ref['sha']}")
        match = re.search(r"^manifest-sha256 ([0-9a-f]{64})$", tag["message"], re.M)
        if match:
            return match[1]
    # The first internal platform baseline predates the annotated release format.
    if version == "0.0.1-baseline.1" and ref["sha"] == "fe0bae86c42a51f1499ea138f8e8451dd30e6b7f":
        metadata = api(f"releases/tags/v{version}")
        for asset in metadata["assets"]:
            if asset["name"] == "manifest.json" and asset.get("digest"):
                return asset["digest"].removeprefix("sha256:")
    raise ValueError("Release tag does not pin an installer manifest.")


def fetch(version, target, bundle=None, fingerprint=None):
    """Acquire the release through repository access controls and check it before loading."""
    arch = sp.check_output(["docker", "version", "--format", "{{.Server.Arch}}"], text=True).strip()
    if arch not in ("amd64", "arm64"):
        raise ValueError("The Docker server must run Linux amd64 or arm64.")
    archive = f"runtime-{arch}.tar.gz"
    names = ("manifest.json", BOOTSTRAP, archive)
    if bundle:
        for name in names:
            shutil.copyfile(bundle / name, target / name)
    else:
        fingerprint = manifest_digest(version)
        sp.run(
            [
                "gh",
                "release",
                "download",
                "v" + version,
                "--repo",
                REPO,
                "--dir",
                str(target),
                *[arg for name in names for arg in ("--pattern", name)],
            ],
            check=True,
        )
    manifest_file = target / "manifest.json"
    if digest(manifest_file) != fingerprint:
        raise ValueError("Release manifest differs from the trusted digest.")
    manifest = json.loads(manifest_file.read_bytes())
    if manifest["version"] != version:
        raise ValueError("Release version mismatch.")
    if manifest["keyless_attestation"]:
        sp.run(
            [
                "gh",
                "attestation",
                "verify",
                str(manifest_file),
                "--repo",
                REPO,
                "--signer-workflow",
                REPO + "/.github/workflows/release.yml",
            ],
            check=True,
        )
    for name in (BOOTSTRAP, archive):
        if digest(target / name) != manifest["sha256"][name]:
            raise ValueError(f"Invalid release checksum for {name}.")
    image_id = manifest["images"][arch]
    # Docker's containerd image store (the default for new Docker 29 installations) names a
    # loaded OCI image by its manifest digest instead of its config digest. Newer releases
    # pin both; older ones pin only the config digest.
    image_manifest = manifest.get("image_manifests", {}).get(arch)
    for pinned in (image_id, image_manifest):
        if pinned is not None and not re.fullmatch(r"sha256:[0-9a-f]{64}", pinned):
            raise ValueError("Invalid image ID.")
    with zipfile.ZipFile(target / BOOTSTRAP) as kit:
        for name in KIT:
            (target / name).write_bytes(kit.read(name))
    if (target / "VERSION").read_text().strip() != version:
        raise ValueError("Bootstrap version mismatch.")
    sp.run(["docker", "load", "-i", str(target / archive)], check=True, stdout=sp.DEVNULL)
    loaded = [
        ref
        for ref in (image_id, image_manifest)
        if ref
        and sp.run(
            ["docker", "image", "inspect", ref], stdout=sp.DEVNULL, stderr=sp.DEVNULL
        ).returncode
        == 0
    ]
    if not loaded:
        raise ValueError("The loaded image does not match the release manifest.")
    (target / archive).unlink()
    (target / "courses").chmod(0o700)
    return loaded[0]

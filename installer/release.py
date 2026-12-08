"""Acquire verified release assets, with the repository's signed release tag as the trust root.

A signed-in GitHub CLI is used when present (it is required while the repository is private and
also verifies the release's keyless attestation); without it, a public repository's release is
read over HTTPS from GitHub. Either way every file is checked against the manifest digest that
the annotated release tag pins."""

import hashlib
import json
import os
import re
import shutil
import subprocess as sp
import tempfile
import urllib.error
import urllib.request
import zipfile
from functools import cache

REPO = "TrickTicAI/courses"
VERSION = re.compile(r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[a-z0-9]+(?:\.[a-z0-9]+)*)?")
GIT_URL = "https://github.com/{}.git"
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


@cache
def signed_in():
    """Whether a GitHub CLI is installed and signed in."""
    if not shutil.which("gh"):
        return False
    return sp.run(["gh", "auth", "status"], stdout=sp.DEVNULL, stderr=sp.DEVNULL).returncode == 0


def https(url, accept="application/vnd.github+json"):
    headers = {"Accept": accept, "User-Agent": "courses-installer"}
    # Optional: a token only raises GitHub's limit of 60 anonymous API requests an hour per address.
    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if token and url.startswith("https://api.github.com/"):
        headers["Authorization"] = "Bearer " + token
    try:
        return urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60)
    except urllib.error.HTTPError as error:
        if error.code in (403, 429) and error.headers.get("x-ratelimit-remaining") == "0":
            raise RuntimeError(
                "GitHub's hourly limit for anonymous requests from this address is used up."
                " Try again within the hour, or set GITHUB_TOKEN to any GitHub token."
            ) from None
        raise


def api(path):
    if signed_in():
        return json.loads(sp.check_output(["gh", "api", f"repos/{REPO}/{path}"]))
    with https(f"https://api.github.com/repos/{REPO}/{path}") as response:
        return json.loads(response.read())


def download(version, target, names):
    if signed_in():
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
        return
    for name in names:
        url = f"https://github.com/{REPO}/releases/download/v{version}/{name}"
        with https(url, "application/octet-stream") as response, (target / name).open("wb") as file:
            shutil.copyfileobj(response, file, 1024 * 1024)


def tag_message(version):
    """The annotated release tag's message: through git over HTTPS when git is installed and the
    GitHub CLI is not signed in (no API request, so no anonymous rate limit), else the API."""
    if signed_in() or not shutil.which("git"):
        ref = api(f"git/ref/tags/v{version}")["object"]
        return api(f"git/tags/{ref['sha']}")["message"] if ref["type"] == "tag" else ""
    tag = f"refs/tags/v{version}"
    with tempfile.TemporaryDirectory() as tmp:
        git = ["git", "-c", "init.defaultBranch=main", "-C", tmp]
        sp.run(git + ["init", "-q", "--bare"], check=True)
        sp.run(
            git + ["fetch", "-q", "--depth=1", "--filter=tree:0", GIT_URL.format(REPO), f"{tag}:{tag}"],
            check=True,
            stdin=sp.DEVNULL,
            env={**os.environ, "GIT_TERMINAL_PROMPT": "0"},
        )
        if sp.check_output(git + ["cat-file", "-t", tag], text=True).strip() != "tag":
            return ""
        return sp.check_output(git + ["cat-file", "tag", tag], text=True).split("\n\n", 1)[1]


def manifest_digest(version):
    message = tag_message(version)
    if message:
        match = re.search(r"^manifest-sha256 ([0-9a-f]{64})$", message, re.M)
        if match:
            return match[1]
    # The first internal platform baseline predates the annotated release format.
    if version == "0.0.1-baseline.1" and api(f"git/ref/tags/v{version}")["object"]["sha"] == "fe0bae86c42a51f1499ea138f8e8451dd30e6b7f":
        metadata = api(f"releases/tags/v{version}")
        for asset in metadata["assets"]:
            if asset["name"] == "manifest.json" and asset.get("digest"):
                return asset["digest"].removeprefix("sha256:")
    raise ValueError("Release tag does not pin an installer manifest.")


def fetch(version, target, bundle=None, fingerprint=None):
    """Acquire the release and check it against the tag-pinned manifest before loading."""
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
        download(version, target, names)
    manifest_file = target / "manifest.json"
    if digest(manifest_file) != fingerprint:
        raise ValueError("Release manifest differs from the trusted digest.")
    manifest = json.loads(manifest_file.read_bytes())
    if manifest["version"] != version:
        raise ValueError("Release version mismatch.")
    if manifest["keyless_attestation"] and not signed_in():
        print(
            "Release files checked against the digests its tag pins. Sign in the GitHub CLI"
            " (gh auth login) to also verify the release's signed build record.",
            flush=True,
        )
    elif manifest["keyless_attestation"]:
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

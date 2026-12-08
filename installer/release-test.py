#!/usr/bin/env python3
"""Release acquisition from a local bundle with a stub Docker: the classic image store names a
loaded image by its config digest, the containerd image store by its manifest digest."""

import hashlib
import json
import os
import sys
import tempfile
import zipfile
from pathlib import Path

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
import release  # noqa: E402

VERSION = (here / "VERSION").read_text().strip()
CONFIG = "sha256:" + "c" * 64
MANIFEST = "sha256:" + "a" * 64
STUB = """#!/bin/sh
# Stub Docker: amd64 server; "image inspect" knows only $STUB_PRESENT.
case "$1 $2" in
  "version --format") echo amd64 ;;
  "load -i") exit 0 ;;
  "image inspect") [ "$3" = "$STUB_PRESENT" ] ;;
  *) echo "unexpected docker $*" >&2; exit 9 ;;
esac
"""


def bundle(root, pins_manifest):
    out = root / "bundle"
    out.mkdir()
    with zipfile.ZipFile(out / release.BOOTSTRAP, "w") as kit:
        kit.writestr("__main__.py", "")
        for name in release.KIT:
            kit.writestr(name, (here / name).read_bytes())
    (out / "runtime-amd64.tar.gz").write_bytes(b"not loaded by the stub")
    data = {
        "version": VERSION,
        "images": {"amd64": CONFIG},
        "registry_digest": None,
        "keyless_attestation": False,
        "sha256": {n: release.digest(out / n) for n in (release.BOOTSTRAP, "runtime-amd64.tar.gz")},
    }
    if pins_manifest:
        data["image_manifests"] = {"amd64": MANIFEST}
    (out / "manifest.json").write_text(json.dumps(data))
    return out


def fetch(root, pins_manifest, present):
    source = bundle(root, pins_manifest)
    target = root / "target"
    target.mkdir()
    os.environ["STUB_PRESENT"] = present
    fingerprint = hashlib.sha256((source / "manifest.json").read_bytes()).hexdigest()
    return release.fetch(VERSION, target, source, fingerprint)


def case(pins_manifest, present, expected):
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        try:
            got = fetch(root, pins_manifest, present)
        except ValueError as error:
            got = ValueError(str(error))
        ok = got == expected if isinstance(expected, str) else isinstance(got, ValueError)
        label = f"pins manifest={pins_manifest} loaded as {present[:12]}"
        print(("ok   " if ok else "FAIL ") + label + f" -> {got}")
        return ok


with tempfile.TemporaryDirectory() as bin_dir:
    stub = Path(bin_dir) / "docker"
    stub.write_text(STUB)
    stub.chmod(0o755)
    os.environ["PATH"] = bin_dir + os.pathsep + os.environ["PATH"]
    results = [
        case(False, CONFIG, CONFIG),  # an older release on the classic store
        case(True, CONFIG, CONFIG),  # a newer release on the classic store
        case(True, MANIFEST, MANIFEST),  # a newer release on the containerd store
        case(False, MANIFEST, ValueError),  # an older release on the containerd store
        case(True, "sha256:" + "f" * 64, ValueError),  # some other image was loaded
    ]


def anonymous_cases():
    """Without a signed-in GitHub CLI: HTTPS, an optional token for the API only, a clear rate-limit error."""
    import email.message
    import io
    import urllib.error

    seen = []

    def urlopen(request, timeout):
        seen.append((request.full_url, request.get_header("Authorization")))
        if "limited" in request.full_url:
            headers = email.message.Message()
            headers["x-ratelimit-remaining"] = "0"
            raise urllib.error.HTTPError(request.full_url, 403, "rate limit exceeded", headers, io.BytesIO())
        return io.BytesIO(b'{"object": {"type": "tag", "sha": "x"}}')

    real, release.urllib.request.urlopen = release.urllib.request.urlopen, urlopen
    release.signed_in.cache_clear()
    path = os.environ["PATH"]
    os.environ["PATH"] = ""  # no gh
    try:
        os.environ["GITHUB_TOKEN"] = "t"
        release.api("git/ref/tags/v1")
        release.https("https://github.com/x/y/releases/download/v1/a", "application/octet-stream")
        del os.environ["GITHUB_TOKEN"]
        release.api("git/ref/tags/v1")
        token_ok = seen == [
            (f"https://api.github.com/repos/{release.REPO}/git/ref/tags/v1", "Bearer t"),
            ("https://github.com/x/y/releases/download/v1/a", None),
            (f"https://api.github.com/repos/{release.REPO}/git/ref/tags/v1", None),
        ]
        try:
            release.api("limited")
            limit_ok = False
        except RuntimeError as error:
            limit_ok = "GITHUB_TOKEN" in str(error)
    finally:
        os.environ["PATH"] = path
        release.urllib.request.urlopen = real
        release.signed_in.cache_clear()
    print(("ok   " if token_ok else "FAIL ") + "anonymous HTTPS, token sent to the API only")
    print(("ok   " if limit_ok else "FAIL ") + "rate limit explained")
    return [token_ok, limit_ok]




def git_tag_case():
    """Without a signed-in GitHub CLI but with git: the pinned digest comes from the annotated tag, no API."""
    import subprocess

    with tempfile.TemporaryDirectory() as tmp:
        repo = Path(tmp) / "repo"
        run = lambda *a: subprocess.run(["git", "-C", str(repo), *a], check=True, capture_output=True)  # noqa: E731
        subprocess.run(["git", "init", "-q", str(repo)], check=True)
        run("-c", "user.name=t", "-c", "user.email=t@example.test", "commit", "-q", "--allow-empty", "-m", "x")
        run("-c", "user.name=t", "-c", "user.email=t@example.test", "tag", "-a", "v9.9.9", "-m", "Courses v9.9.9\nmanifest-sha256 " + "b" * 64)
        run("tag", "v9.9.8")  # lightweight: pins nothing
        api_calls = []
        real_api, release.api = release.api, lambda path: api_calls.append(path)
        real_url, release.GIT_URL = release.GIT_URL, "file://" + str(repo) + "{}"
        real_repo, release.REPO = release.REPO, ""
        release.signed_in.cache_clear()
        path = os.environ["PATH"]
        os.environ["PATH"] = os.pathsep.join(d for d in path.split(os.pathsep) if not (Path(d) / "gh").exists())
        try:
            pinned = release.manifest_digest("9.9.9") == "b" * 64
            try:
                release.manifest_digest("9.9.8")
                light = False
            except ValueError:
                light = True
        finally:
            os.environ["PATH"] = path
            release.api, release.GIT_URL, release.REPO = real_api, real_url, real_repo
            release.signed_in.cache_clear()
    ok = pinned and light and not api_calls
    print(("ok   " if ok else "FAIL ") + "tag digest read with git, no API request; a lightweight tag is refused")
    return [ok]


results += anonymous_cases()
results += git_tag_case()
sys.exit(0 if all(results) else 1)

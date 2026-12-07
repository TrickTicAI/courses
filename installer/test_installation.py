"""Fixtures for disposable, loopback-only installer acceptance tests."""

import hashlib
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess as sp

installer = Path(__file__).resolve().with_name("courses")


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def setup(home, bundle):
    env = dict(
        os.environ,
        COURSES_BUNDLE=str(bundle),
        COURSES_INSTALL_DIR=str(home),
        COURSES_PORT=str(free_port()),
        COURSES_MANIFEST_SHA256=hashlib.sha256(
            (bundle / "manifest.json").read_bytes()
        ).hexdigest(),
    )
    # The bootstrap writes its setup code to stdout: never copy that into test logs.
    sp.run([installer, "install"], env=env, stdout=sp.DEVNULL, check=True)
    return env


def config(home):
    return json.loads((home / "config.json").read_bytes())


def containers(project, service=None):
    args = [
        "docker",
        "ps",
        "-aq",
        "--filter",
        "label=com.docker.compose.project=" + project,
    ]
    if service:
        args += ["--filter", "label=com.docker.compose.service=" + service]
    return sp.check_output(args, text=True).split()


def sql(home, statement):
    (cid,) = containers(config(home)["project"], "postgres")
    return sp.check_output(
        [
            "docker",
            "exec",
            "-i",
            cid,
            "psql",
            "-XAtq",
            "-v",
            "ON_ERROR_STOP=1",
            "-U",
            "courses",
            "-d",
            "courses",
        ],
        input=statement,
        text=True,
    ).strip()


def destroy(home):
    if not (home / "config.json").exists():
        return
    project = config(home)["project"]
    for kind, ids in [
        ("container", containers(project)),
        *[
            (
                kind,
                sp.check_output(
                    [
                        "docker",
                        kind,
                        "ls",
                        "-q",
                        "--filter",
                        "label=com.docker.compose.project=" + project,
                    ],
                    text=True,
                ).split(),
            )
            for kind in ("network", "volume")
        ],
    ]:
        if ids:
            sp.run(
                ["docker", kind, "rm", *(["-f"] if kind == "container" else []), *ids],
                check=True,
                stdout=sp.DEVNULL,
            )
    shutil.rmtree(home)

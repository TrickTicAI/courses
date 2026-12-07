#!/usr/bin/env python3
"""Destroy one disposable installation, then recover its course and file on a new one."""

import argparse
import contextlib
import json
import os
from pathlib import Path
import secrets
import subprocess as sp
import tempfile
import time

from uuid import uuid4

from offsite import aws, keys, object_url

STORE_IMAGE = "chrislusf/seaweedfs:3.99@sha256:8d5b323911a996d5ea152115306bed468d9a849d72bcbb3800ea8d91b7728563"
from test_installation import setup, destroy, sql


def drill(base, bundle):
    key = base / "owner.age"
    sp.run(["age-keygen", "-o", key], check=True, stderr=sp.DEVNULL)
    recipient = sp.check_output(["age-keygen", "-y", key], text=True).strip()
    store = dict(
        accessKey="fixture" + secrets.token_hex(5),
        secretKey=secrets.token_hex(24),
        bucket="courses-test",
        prefix="school",
        region="us-east-1",
        keep=1,
        recipient=recipient,
    )
    fixture = "courses-offsite-" + secrets.token_hex(6)
    store_env = dict(
        os.environ,
        AWS_ACCESS_KEY_ID=store["accessKey"],
        AWS_SECRET_ACCESS_KEY=store["secretKey"],
    )
    with contextlib.ExitStack() as clean:
        sp.run(
            [
                "docker",
                "run",
                "--rm",
                "-d",
                "--name",
                fixture,
                "-e",
                "AWS_ACCESS_KEY_ID",
                "-e",
                "AWS_SECRET_ACCESS_KEY",
                "-p",
                "127.0.0.1::8333",
                STORE_IMAGE,
                "server",
                "-s3",
                "-dir=/data",
                "-volume.max=8",
                "-master.volumeSizeLimitMB=64",
            ],
            env=store_env,
            check=True,
            stdout=sp.DEVNULL,
        )
        clean.callback(sp.run, ["docker", "rm", "-fv", fixture], stdout=sp.DEVNULL)
        endpoint = (
            "http://"
            + sp.check_output(
                ["docker", "port", fixture, "8333/tcp"], text=True
            ).strip()
        )
        store["endpoint"] = endpoint
        deadline = time.monotonic() + 60
        while True:
            try:
                aws(store, "s3api", "list-buckets")
                break
            except sp.CalledProcessError:
                if time.monotonic() >= deadline:
                    raise
                time.sleep(0.2)
        aws(store, "s3api", "create-bucket", "--bucket", store["bucket"])
        path = base / "recovery.json"
        path.write_text(json.dumps(store))
        path.chmod(0o600)
        src, dst = base / "source", base / "replacement"
        clean.callback(destroy, src)
        source = setup(src, bundle)
        # Configure through the installer. Capture activation without touching the host's user manager.
        commands = base / "tools"
        commands.mkdir()
        systemctl = commands / "systemctl"
        systemctl.write_text('#!/bin/sh\nprintf "%s\\n" "$*" >> "$HOME/timer-calls"\n')
        systemctl.chmod(0o700)
        timer_env = dict(
            source, HOME=str(base), PATH=str(commands) + ":" + source["PATH"]
        )
        sp.run(
            [src / "courses", "install", "--offsite-config", path],
            env=timer_env,
            stdout=sp.DEVNULL,
            check=True,
        )
        (timer,) = (base / ".config/systemd/user").glob("courses-*-backup.timer")
        assert (
            "OnCalendar=daily" in timer.read_text()
            and "Persistent=true" in timer.read_text()
        )
        assert "--user enable --now " + timer.name in (base / "timer-calls").read_text()
        assert "backup-offsite" in timer.with_suffix(".service").read_text()
        assert (src / "offsite.json").stat().st_mode & 0o077 == 0
        file_id = str(uuid4())
        data = secrets.token_hex(96)
        sql(
            src,
            f"""INSERT INTO courses(slug,title) VALUES ('drill','Restored lesson');
          INSERT INTO media_assets(id,url,mime_type) VALUES ('{file_id}','/api/courses/media/{file_id}','text/plain');
          INSERT INTO courses_asset_files(asset_id,course_id,name,data)
          SELECT '{file_id}',id,'lesson.txt',decode('{data}','hex') FROM courses WHERE slug='drill';""",
        )
        for _ in range(2):
            sp.run([src / "courses", "backup-offsite"], env=source, check=True)
        snapshots = keys(store)
        assert len(snapshots) == 1, "Retention did not prune the older snapshot"
        cipher = base / "cipher.age"
        aws(
            store,
            "s3",
            "cp",
            object_url(store, snapshots[0]),
            str(cipher),
            "--only-show-errors",
        )
        assert cipher.read_bytes().startswith(b"age-encryption.org/v1"), (
            "S3 object was not encrypted"
        )
        assert (
            sql(
                src,
                "SELECT value->'value'->>'lastSuccess' IS NOT NULL FROM settings WHERE key='system.backup'",
            )
            == "t"
        )
        destroy(src)
        clean.callback(destroy, dst)
        dest = setup(dst, bundle)
        assert sql(dst, "SELECT count(*) FROM courses WHERE slug='drill'") == "0"
        sp.run(
            [
                dst / "courses",
                "restore-offsite",
                "--offsite-config",
                path,
                "--identity",
                key,
            ],
            env=dest,
            check=True,
        )
        assert (
            sql(dst, "SELECT title FROM courses WHERE slug='drill'")
            == "Restored lesson"
        )
        assert (
            sql(
                dst,
                f"SELECT encode(data,'hex') FROM courses_asset_files WHERE asset_id='{file_id}'",
            )
            == data
        )
        print(
            "Encrypted S3 restore on a clean installation verified course, file bytes and retention."
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--bundle", type=Path, required=True)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as folder:
        drill(Path(folder), args.bundle.resolve())

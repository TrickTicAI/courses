#!/usr/bin/env python3
"""Run production web and worker processes under the network observer, with a fake release list."""

import argparse
from importlib.machinery import SourceFileLoader
from importlib.util import module_from_spec, spec_from_loader
import json
import os
from pathlib import Path
import subprocess as sp
import tempfile
import time
from urllib.request import urlopen

from test_installation import config, containers, destroy, setup, sql

here = Path(__file__).resolve().parent
loader = SourceFileLoader("kit", str(here / "courses"))
kit = module_from_spec(spec_from_loader(loader.name, loader))
loader.exec_module(kit)


def test(root, bundle):
    try:
        setup(root, bundle)
        c = config(root)
        override = root / "privacy.json"
        service = {
            "volumes": [
                str(here / "outbound-guard.cjs") + ":/tmp/network-guard.cjs:ro"
            ],
            "environment": {"NODE_OPTIONS": "--require=/tmp/network-guard.cjs"},
        }
        override.write_text(
            json.dumps({"services": {"app": service, "worker": service}})
        )
        kit.compose(
            root,
            c,
            "-f",
            str(override),
            "up",
            "-d",
            "--wait",
            "--wait-timeout",
            "180",
            "app",
            "worker",
        )
        url = "http://127.0.0.1:" + str(c["port"])
        for path in (
            "/en",
            "/he/courses",
            "/api/health/ready",
            "/api/auth/get-session",
            "/en/setup",
        ):
            with urlopen(url + path, timeout=20) as page:
                assert page.status == 200
                page.read()
        (worker,) = containers(c["project"], "worker")
        trigger = """import { PgBoss } from 'pg-boss';
          const boss=new PgBoss({connectionString:process.env.DATABASE_URL,supervise:false,schedule:false});
          await boss.start(); await boss.send('system.inspect',{}); await boss.send('system.inspect',{}); await boss.stop();"""
        sp.run(
            ["docker", "exec", worker, "node", "--input-type=module", "-e", trigger],
            check=True,
            stdout=sp.DEVNULL,
        )
        deadline = time.monotonic() + 90
        while (
            int(
                sql(
                    root,
                    "SELECT count(*) FROM pgboss.job WHERE name='system.inspect' AND state='completed'",
                )
            )
            < 2
        ):
            if time.monotonic() > deadline:
                raise RuntimeError("Scheduled inspections did not complete.")
            time.sleep(0.3)
        logs = kit.compose(
            root,
            c,
            "logs",
            "--no-color",
            "app",
            "worker",
            capture_output=True,
            text=True,
        ).stdout
        assert logs.count("COURSES_EGRESS_GUARD_READY") >= 2
        assert (
            "UNEXPECTED_OUTBOUND" not in logs
            and logs.count("ANONYMOUS_RELEASE_CHECK") == 1
        )
        assert (
            sql(
                root,
                "SELECT value->'value'->>'latest' FROM settings WHERE key='system.release'",
            )
            == "99.0.0"
        )
        print(
            "Observed production boot, pages, session, setup and two worker inspections; only one anonymous release request."
        )
    finally:
        destroy(root)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--bundle", type=Path, required=True)
    args = p.parse_args()
    with tempfile.TemporaryDirectory() as folder:
        test(Path(folder) / "school", args.bundle.resolve())

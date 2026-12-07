#!/usr/bin/env python3
"""Exercise each degraded status on a private stack. Only the tiny test tmpfs is filled."""

import argparse
from http.cookiejar import CookieJar
from importlib.machinery import SourceFileLoader
from importlib.util import module_from_spec, spec_from_loader
import json
from pathlib import Path
import secrets
import subprocess as sp
import tempfile
from urllib.request import build_opener, HTTPCookieProcessor, Request
from test_installation import config, containers, destroy, setup, sql

here = Path(__file__).resolve().parent
loader = SourceFileLoader("kit", str(here / "courses"))
kit = module_from_spec(spec_from_loader(loader.name, loader))
loader.exec_module(kit)


def diagnostics(root, bundle):
    try:
        env = setup(root, bundle)
        c = config(root)
        url = "http://127.0.0.1:" + str(c["port"])
        http = build_opener(HTTPCookieProcessor(CookieJar()))

        def post(path, data):
            req = Request(
                url + path,
                data=json.dumps(data).encode(),
                headers={"Content-Type": "application/json", "Origin": url},
            )
            with http.open(req) as res:
                return json.load(res)

        login = dict(email="owner@example.invalid", password=secrets.token_hex(16))
        post("/api/setup/claim", dict(login, code=c["code"], name="Fixture owner"))
        post("/api/auth/sign-in/email", login)
        # Install a failed job without logging its potentially sensitive payload.
        (worker,) = containers(c["project"], "worker")
        trigger = """import { PgBoss } from 'pg-boss';
          const boss=new PgBoss({connectionString:process.env.DATABASE_URL,supervise:false,schedule:false});
          await boss.start(); await boss.createQueue('fixture.job',{retryLimit:0});
          const id=await boss.send('fixture.job',{details:'private job content'}); await boss.fetch('fixture.job');
          await boss.fail('fixture.job',id); await boss.stop(); console.log(id);"""
        job = sp.check_output(
            ["docker", "exec", worker, "node", "--input-type=module", "-e", trigger],
            text=True,
        ).strip()
        assert post("/api/admin/system/retry", dict(name="fixture.job", id=job)) == {
            "retried": True
        }
        assert post("/api/admin/system/retry", dict(name="fixture.job", id=job)) == {
            "retried": False
        }
        support = http.open(url + "/api/admin/system/support").read()
        assert (
            b"private job content" not in support
            and login["email"].encode() not in support
        )
        # Save SMTP through the normal settings API, then attempt a real delivery to a closed local port.
        req = Request(
            url + "/api/admin/settings",
            method="PATCH",
            data=json.dumps(
                {
                    "section": "smtp",
                    "value": {
                        "host": "127.0.0.1",
                        "port": 1,
                        "tls": "implicit",
                        "from": "fixture@example.invalid",
                    },
                }
            ).encode(),
            headers={"Content-Type": "application/json", "Origin": url},
        )
        http.open(req).close()
        from urllib.error import HTTPError

        try:
            post(
                "/api/admin/settings/test-email", {"to": login["email"], "locale": "en"}
            )
        except HTTPError as e:
            assert e.code == 502
        else:
            raise AssertionError("A closed mail port accepted a message.")
        override = root / "disk.json"
        override.write_text(
            json.dumps(
                {
                    "services": {
                        "app": {
                            "tmpfs": ["/probe:rw,size=256k,mode=1777"],
                            "environment": {"COURSES_STORAGE_PATH": "/probe"},
                        }
                    }
                }
            )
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
        )
        (app,) = containers(c["project"], "app")
        sp.run(
            [
                "docker",
                "exec",
                app,
                "dd",
                "if=/dev/zero",
                "of=/probe/load",
                "bs=1024",
                "count=240",
            ],
            check=True,
            stderr=sp.DEVNULL,
        )
        kit.compose(root, c, "stop", "worker")
        sql(
            root,
            "UPDATE pgboss.job SET completed_on=now()-interval '5 minutes' WHERE name LIKE 'health-%' AND state='completed'",
        )
        sql(
            root,
            "UPDATE drizzle.__drizzle_migrations SET hash='pending-test' WHERE name=(SELECT min(name) FROM drizzle.__drizzle_migrations)",
        )
        page = http.open(url + "/en/admin/system").read().decode()
        result = sp.run(
            [root / "courses", "health"], env=env, text=True, capture_output=True
        )
        assert result.returncode == 5, "CLI did not return a degraded status"
        for message in (
            "Update pending.",
            "No recent heartbeat.",
            "Delivery failed.",
            "Less than 10% free.",
        ):
            assert message in page and message in result.stdout, (
                "Screen and CLI must both say: " + message
            )
        print(
            "Real owner and CLI saw all four degraded states; failed job retried exactly once."
        )
    finally:
        destroy(root)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--bundle", required=True, type=Path)
    args = p.parse_args()
    with tempfile.TemporaryDirectory() as folder:
        diagnostics(Path(folder) / "school", args.bundle.resolve())

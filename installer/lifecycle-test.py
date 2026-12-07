#!/usr/bin/env python3
"""Black-box lifecycle test with a private previous tag, candidate bundle and a real database."""

import argparse
import contextlib
import hashlib
import json
import os
import re
import sys
import secrets
import socket
import subprocess as sp
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

root = Path(__file__).resolve().parents[1]
p = argparse.ArgumentParser(description=__doc__)
p.add_argument("--bundle", type=Path, required=True)
p.add_argument("--previous-tag")
p.add_argument("--previous-bundle", type=Path)
args = p.parse_args()


def run(cmd, **kwargs):
    return sp.run(cmd, check=True, **kwargs)


def env_bundle(bundle):
    return {
        "COURSES_BUNDLE": str(bundle.resolve()),
        "COURSES_MANIFEST_SHA256": hashlib.sha256(
            (bundle / "manifest.json").read_bytes()
        ).hexdigest(),
        "COURSES_VERSION": json.loads((bundle / "manifest.json").read_text())["version"],
    }


def doc(name):
    md = (root / "docs/install/with-your-agent.md").read_text()
    return re.search(r"<!-- " + name + r"-command -->\n```sh\n(.*?)\n```", md, re.S)[1]


def http(url, data=None):
    req = urllib.request.Request(
        url,
        data=json.dumps(data).encode() if data is not None else None,
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            return response.status, response.read()
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read()


def setup_check(url, code):
    status, page = http(url + "/en/setup")
    assert status == 200 and b"<form" in page, "Setup wizard did not render."
    account = dict(
        email="installer@example.invalid", password=secrets.token_urlsafe(24), name="Installer Test"
    )
    status, state = http(url + "/api/setup/status")
    assert status == 200 and json.loads(state) == {
        "state": "unclaimed",
        "codeConfigured": True,
        "ownerEmailLocked": True,
    }
    for body, expected in ((account, 400), (dict(account, code="incorrect"), 403)):
        status, _ = http(url + "/api/setup/claim", body)
        assert status == expected, (
            f"Setup accepted an unauthorized claim or missing route ({status})."
        )
    status, _ = http(
        url + "/api/setup/claim", dict(account, code=code, email="another@example.invalid")
    )
    assert status == 403, "Locked owner email was ignored."
    status, _ = http(url + "/api/setup/claim", dict(account, code=code))
    assert status == 201, f"Correct setup code rejected ({status})."
    status, _ = http(url + "/api/setup/claim", dict(account, code=code))
    assert status == 403, "Setup code was reusable."


def trial(base, prior, candidate):
    home = base / ("previous" if prior else "fresh")
    env = dict(
        os.environ,
        COURSES_INSTALL_DIR=str(home),
        COURSES_BIND_ADDRESS="127.0.0.1",
        # Evaluate disk health on the container's private filesystem during this trial.
        COURSES_STORAGE_PATH="/dev/shm",
        COURSES_OWNER_EMAIL="installer@example.invalid",
    )
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        env["COURSES_PORT"] = str(sock.getsockname()[1])
    url = "http://127.0.0.1:" + env["COURSES_PORT"]
    cli = str(home / "courses")

    def startup_errors():
        config_file = home / "config.json"
        if not config_file.is_file():
            return []
        project = json.loads(config_file.read_bytes())["project"]
        cids = sp.check_output(["docker", "ps", "-aq", "--filter",
                                "label=com.docker.compose.project=" + project], text=True).splitlines()
        errors = []
        for cid in cids:
            logs = sp.run(["docker", "logs", cid], capture_output=True, text=True)
            errors.extend(line for line in (logs.stdout + logs.stderr).splitlines()
                          if re.search(r'\b(error|fatal|panic|exception)\b|"status":\s*5\d\d', line, re.I))
        return errors

    def output(cmd, **kw):
        result = sp.run(cmd, capture_output=True, text=True, **kw)
        if result.returncode:
            if result.returncode == 5:
                for line in startup_errors():
                    print(line[:500], file=sys.stderr)
            print(result.stderr, file=sys.stderr)
            result.check_returncode()
        return result.stdout

    def install_previous(cmd):
        try:
            return output(cmd, env=env)
        except sp.CalledProcessError as failure:
            # This archived release probes the transient initdb Unix socket.
            # A probe before CREATE DATABASE, or while the final server is
            # still starting, is recorded as FATAL, and its historical-log
            # check refuses an otherwise healthy installation. The current
            # installer ignores the second line itself (installer/courses).
            errors = startup_errors()
            transient = ('FATAL:  database "courses" does not exist',
                         "FATAL:  the database system is starting up")
            if (env["COURSES_VERSION"] != "0.0.1-baseline.1" or failure.returncode != 5
                    or not errors or not all(any(text in line for text in transient)
                                             for line in errors)):
                raise
            assert sql("SELECT current_database()") == "courses"
            # Keep the initialized volume. Cold-start all the original services
            # and require the archived health command to pass with clean logs.
            output([cli, "stop"], env=env)
            return output([cli, "install"], env=env)

    def check_health():
        run(["sh", "-ec", doc("health")], env=env)

    def service(name):
        cfg = json.loads((home / "config.json").read_text())
        return output(
            [
                "docker",
                "ps",
                "-q",
                "--filter",
                f"label=com.docker.compose.project={cfg['project']}",
                "--filter",
                "label=com.docker.compose.service=" + name,
            ]
        ).strip()

    def sql(query):
        cid = service("postgres")
        return output(
            [
                "docker",
                "exec",
                cid,
                "psql",
                "-XAt",
                "-v",
                "ON_ERROR_STOP=1",
                "-U",
                "courses",
                "-d",
                "courses",
                "-c",
                query,
            ]
        ).strip()

    with contextlib.ExitStack() as cleanup:

        def down():
            if (home / "config.json").exists():
                cfg = json.loads((home / "config.json").read_text())
                base_env = dict(
                    os.environ,
                    RUNTIME_IMAGE=cfg["image"],
                    MEDIA_VOLUME=cfg.get("media_volume", cfg["project"] + "_media"),
                    SECRET_KEY=cfg["secret"],
                    DB_PASSWORD=cfg["db_password"],
                    APP_URL=url,
                    APP_PORT=env["COURSES_PORT"],
                    BIND_ADDRESS="127.0.0.1",
                    SETUP_CODE=cfg["code"],
                )
                run(
                    [
                        "docker",
                        "compose",
                        "-p",
                        cfg["project"],
                        "-f",
                        str(home / "versions" / cfg["version"] / "compose.yaml"),
                        "down",
                        "-v",
                        "--remove-orphans",
                    ],
                    env=base_env,
                )

                # Restore stages media into a new volume. Retire only this disposable installation's volumes.
                volumes = output(["docker", "volume", "ls", "-q", "--filter", "label=com.docker.compose.project="+cfg["project"]]).splitlines()
                if volumes:
                    run(["docker", "volume", "rm", *volumes])

        cleanup.callback(down)
        if prior and args.previous_bundle:
            env.update(env_bundle(args.previous_bundle))
            result = install_previous(
                [
                    "python3",
                    str(args.previous_bundle / "courses-installer.pyz"),
                    "install",
                    "--version",
                    env["COURSES_VERSION"],
                ],
            )
        elif prior:
            env["COURSES_VERSION"] = args.previous_tag.removeprefix("v")
            result = install_previous(["sh", "-ec", doc("install")])
        else:
            env.update(env_bundle(candidate))
            result = output([str(root / "installer/courses"), "install"], env=env)
        cfg = json.loads((home / "config.json").read_text())
        assert (home / "config.json").stat().st_mode & 0o777 == 0o600
        assert cfg["code"] in result and url + "/en/setup" in result
        assert cfg["secret"] not in result and cfg["db_password"] not in result
        output([cli, "install"], env=env)
        assert cfg == json.loads((home / "config.json").read_text()), (
            "Installer rerun changed state."
        )
        check_health()
        assert http(url + "/api/health/ready")[0] == 200
        sql("INSERT INTO courses(slug,title) VALUES ('lifecycle','Survives')")
        if prior:
            env.update(env_bundle(candidate))
            update_log = output([cli, "update", "--version", env["COURSES_VERSION"]], env=env)
            pre_update = Path(re.search(r"^Backup saved in (.+)$", update_log, re.M)[1])
            assert json.loads((home / "config.json").read_bytes())["version"] != cfg["version"]
            assert sql("SELECT title FROM courses WHERE slug='lifecycle'") == "Survives"
        if not prior:
            setup_check(url, cfg["code"])
        def media_file(script):
            return output(["docker", "exec", service("app"), "node", "-e", script])

        media_file("require('fs').writeFileSync(process.env.COURSES_MEDIA_DIR+'/lifecycle.txt', 'original')")
        result = output([cli, "backup"], env=env)
        backup = Path(result.strip().split("Backup saved in ")[-1])
        sql("UPDATE courses SET title='Changed' WHERE slug='lifecycle'")
        media_file("require('fs').writeFileSync(process.env.COURSES_MEDIA_DIR+'/lifecycle.txt', 'changed')")
        run([cli, "restore", str(backup)], env=env)
        assert media_file("process.stdout.write(require('fs').readFileSync(process.env.COURSES_MEDIA_DIR+'/lifecycle.txt'))") == "original"
        assert sql("SELECT title FROM courses WHERE slug='lifecycle'") == "Survives"
        check_health()
        if prior:
            run([cli, "restore", str(pre_update)], env=env)
            rolled_back = json.loads((home / "config.json").read_bytes())
            assert (rolled_back["version"], rolled_back["image"]) == (cfg["version"], cfg["image"])
            assert sql("SELECT title FROM courses WHERE slug='lifecycle'") == "Survives"
            check_health()
        # A stopped process and an error logged by a still-healthy DB must both fail health.
        if not prior:
            run([root / "installer/test-https.sh", cfg["project"], env["COURSES_PORT"]])
            worker = output(
                [
                    "docker",
                    "ps",
                    "-q",
                    "--filter",
                    "label=com.docker.compose.project=" + cfg["project"],
                    "--filter",
                    "label=com.docker.compose.service=worker",
                ]
            ).strip()
            run(["docker", "stop", worker], stdout=sp.DEVNULL)
            assert sp.run([cli, "health"], env=env, capture_output=True).returncode == 5
            output([cli, "install"], env=env)
            try:
                sql("SELECT 1/0")
            except sp.CalledProcessError:
                pass
            assert sp.run([cli, "health"], env=env, capture_output=True).returncode == 5
        print("Passed", "previous release upgrade" if prior else "fresh installation", flush=True)


with tempfile.TemporaryDirectory() as tmp:
    trial(Path(tmp), bool(args.previous_tag or args.previous_bundle), args.bundle)

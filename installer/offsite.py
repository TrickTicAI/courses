"""Owner-configured S3 backups. Only the public age recipient lives on this machine."""

import json
import os
import re
import shutil
import subprocess as sp
import tarfile
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from release import atomic

NAME = re.compile(r"[0-9]{8}T[0-9]{6}(?:[0-9]{6})?Z-[0-9a-f]{8}\.tar\.age")
STATUS_SQL = """
INSERT INTO settings (key,value) VALUES ('system.backup',jsonb_build_object('value',
  jsonb_build_object('enabledAt', :ms::bigint, 'lastSuccess', NULL, 'failedAt', NULL)
  || :'change'::jsonb))
ON CONFLICT (key) DO UPDATE SET value=jsonb_build_object('value',
  (settings.value->'value') || :'change'::jsonb);
"""


def mark(root, cfg, pg, field=None):
    ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    patch = {}
    if field == "success":
        patch = {"lastSuccess": ms, "failedAt": None}
    elif field == "failed":
        patch = {"failedAt": ms}
    pg(
        root,
        cfg,
        "psql",
        "-Xq",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "courses",
        "-d",
        "courses",
        "-v",
        f"ms={ms}",
        "-v",
        "change=" + json.dumps(patch),
        input=STATUS_SQL.encode(),
    )


def read_config(path):
    if path.stat().st_mode & 0o077:
        raise ValueError("The off-site configuration must have mode 0600.")
    config = json.loads(path.read_text())
    address = urlsplit(config["endpoint"])
    if (
        not address.hostname
        or address.username
        or address.password
        or address.query
        or address.fragment
        or (
            address.scheme != "https"
            and not (
                address.scheme == "http"
                and address.hostname in ("127.0.0.1", "::1", "localhost")
            )
        )
    ):
        raise ValueError("Use an HTTPS S3 endpoint or a loopback test store.")
    if not re.fullmatch(r"[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]", config["bucket"]):
        raise ValueError("Invalid S3 bucket name.")
    if not re.fullmatch(r"[a-zA-Z0-9_-]+(?:/[a-zA-Z0-9_-]+)*", config["prefix"]):
        raise ValueError("Choose a dedicated object prefix for this school.")
    if not re.fullmatch(r"age1[a-z0-9]{58}", config["recipient"]):
        raise ValueError("Provide the owner's public age recipient.")
    if not 1 <= config["keep"] <= 365:
        raise ValueError("Keep between 1 and 365 snapshots.")
    for key in ("accessKey", "secretKey", "region"):
        if not isinstance(config[key], str) or not config[key]:
            raise ValueError("Missing S3 configuration.")
    return config


def aws(config, *args):
    # Isolate from any credentials, proxy, endpoint or profile on the host.
    env = dict(
        PATH=os.environ["PATH"],
        AWS_ACCESS_KEY_ID=config["accessKey"],
        AWS_SECRET_ACCESS_KEY=config["secretKey"],
        AWS_DEFAULT_REGION=config["region"],
        AWS_EC2_METADATA_DISABLED="true",
        AWS_CONFIG_FILE="/dev/null",
        AWS_SHARED_CREDENTIALS_FILE="/dev/null",
        AWS_PAGER="",
    )
    return sp.check_output(
        ["aws", "--endpoint-url", config["endpoint"], *args], env=env
    )


def keys(config):
    prefix = config["prefix"] + "/"
    result = aws(
        config,
        "s3api",
        "list-objects-v2",
        "--bucket",
        config["bucket"],
        "--prefix",
        prefix,
        "--query",
        "Contents[].Key",
        "--output",
        "json",
    )
    return sorted(
        k[len(prefix) :]
        for k in json.loads(result) or []
        if k.startswith(prefix) and NAME.fullmatch(k[len(prefix) :])
    )


def object_url(config, name):
    return "s3://" + config["bucket"] + "/" + config["prefix"] + "/" + name


def upload(root, cfg, pg, backup):
    try:
        config = read_config(root / "offsite.json")
        with tempfile.TemporaryDirectory(dir=root) as folder:
            dest = Path(folder)
            snapshot = backup(root, cfg, dest)
            name = (
                datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ-")
                + snapshot.name.split("-")[-1]
                + ".tar.age"
            )
            with sp.Popen(
                ["age", "-r", config["recipient"], "-o", str(dest / name)],
                stdin=sp.PIPE,
            ) as encrypt:
                with (
                    encrypt.stdin,
                    tarfile.open(fileobj=encrypt.stdin, mode="w|") as archive,
                ):
                    archive.add(snapshot, arcname="snapshot")
                if encrypt.wait():
                    raise ValueError("Backup encryption failed.")
            aws(
                config,
                "s3",
                "cp",
                str(dest / name),
                object_url(config, name),
                "--only-show-errors",
            )
            for expired in keys(config)[: -config["keep"]]:
                aws(
                    config,
                    "s3api",
                    "delete-object",
                    "--bucket",
                    config["bucket"],
                    "--key",
                    config["prefix"] + "/" + expired,
                )
        mark(root, cfg, pg, "success")
        print("Encrypted off-site backup stored:", name)
    except Exception:
        mark(root, cfg, pg, "failed")
        raise


def recover(root, cfg, args, restore):
    config = read_config(args.offsite_config or root / "offsite.json")
    names = keys(config)
    name = names[-1] if names and args.snapshot == "latest" else args.snapshot
    if name not in names:
        raise ValueError("No matching off-site snapshot.")
    with tempfile.TemporaryDirectory(dir=root) as folder:
        dest = Path(folder)
        encrypted, plain = dest / "backup.age", dest / "backup.tar"
        aws(
            config,
            "s3",
            "cp",
            object_url(config, name),
            str(encrypted),
            "--only-show-errors",
        )
        sp.run(
            ["age", "-d", "-i", str(args.identity), "-o", str(plain), str(encrypted)],
            check=True,
        )
        with tarfile.open(plain) as archive:
            for member in archive:
                path = Path(member.name)
                if (
                    not path.parts
                    or path.parts[0] != "snapshot"
                    or ".." in path.parts
                    or not (member.isfile() or member.isdir())
                ):
                    raise ValueError("Invalid backup archive member.")
                target = dest / path
                if member.isdir():
                    target.mkdir(parents=True, exist_ok=True)
                else:
                    target.parent.mkdir(parents=True, exist_ok=True)
                    with (
                        archive.extractfile(member) as source,
                        target.open("xb") as output,
                    ):
                        shutil.copyfileobj(source, output)
        restore(root, cfg, dest / "snapshot", args)


def install_timer(root, cfg, path, pg):
    config = read_config(path)
    for tool in ("age", "aws", "systemctl"):
        if not shutil.which(tool):
            raise FileNotFoundError("Missing required backup tool: " + tool)
    binary = str(root / "courses")
    if any(c in binary for c in "\n\r"):
        raise ValueError("Install path cannot contain a line break.")
    quoted = (
        '"'
        + binary.replace("\\", "\\\\")
        .replace('"', '\\"')
        .replace("%", "%%")
        .replace("$", "$$")
        + '"'
    )
    unit = cfg["project"] + "-backup"
    unit_dir = Path.home() / ".config/systemd/user"
    unit_dir.mkdir(parents=True, exist_ok=True)
    atomic(root / "offsite.json", json.dumps(config).encode())
    mark(root, cfg, pg)
    tool_path = (
        ":".join(
            dict.fromkeys(
                str(Path(shutil.which(x)).parent)
                for x in ("age", "aws", "docker", "python3")
            )
        )
        + ":/usr/bin:/bin"
    )
    atomic(
        unit_dir / (unit + ".service"),
        (
            "[Unit]\nDescription=Encrypted Courses backup\n[Service]\nType=oneshot\nUMask=0077\n"
            + 'Environment="PATH='
            + tool_path.replace("%", "%%").replace('"', '\\"')
            + '"\nExecStart='
            + quoted
            + " backup-offsite\n"
        ).encode(),
    )
    atomic(
        unit_dir / (unit + ".timer"),
        (
            "[Unit]\nDescription=Daily Courses backup\n[Timer]\nOnCalendar=daily\nPersistent=true\n"
            "RandomizedDelaySec=30m\n[Install]\nWantedBy=timers.target\n"
        ).encode(),
    )
    sp.run(["systemctl", "--user", "daemon-reload"], check=True)
    sp.run(["systemctl", "--user", "enable", "--now", unit + ".timer"], check=True)
    print("Daily backup timer enabled:", unit + ".timer")

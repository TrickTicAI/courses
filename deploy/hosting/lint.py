"""Render the hosting templates and validate variables, routes and persistent volumes."""

import json
import os
from pathlib import Path
import re
import subprocess as sp
import tomllib

import yaml

MEDIA = "/var/lib/courses/media"
root = Path(__file__).resolve().parent
env = dict(
    os.environ,
    RUNTIME_IMAGE="courses:fixture",
    DB_PASSWORD="testdb",
    SECRET_KEY="x" * 48,
    SETUP_CODE="y" * 48,
    APP_URL="http://localhost:3000",
    SERVICE_URL_APP="http://localhost:3000",
    SERVICE_PASSWORD_DB="testdb",
    SERVICE_PASSWORD_64_SECRET="x" * 48,
    SERVICE_PASSWORD_64_SETUP="y" * 48,
)
for host in ("coolify", "dokploy", "portainer"):
    raw = sp.check_output(
        [
            "docker",
            "compose",
            "-f",
            root / host / "docker-compose.yml",
            "config",
            "--format",
            "json",
        ],
        env=env,
    )
    services = json.loads(raw)["services"]
    assert set(services) == {"app", "worker", "postgres", "migrate"}
    assert services["app"]["environment"]["SETUP_CODE"] == env["SETUP_CODE"]
    assert services["app"]["depends_on"]["worker"]["condition"] == "service_healthy"
    assert not services["postgres"].get("ports")
    # The app writes uploads and the worker converts staged videos: both need the same volume.
    volumes = json.loads(raw).get("volumes") or {}
    for name in ("app", "worker"):
        mounts = [m for m in services[name].get("volumes", []) if m["target"] == MEDIA]
        assert len(mounts) == 1, f"{host}: {name} must mount a media volume at {MEDIA}"
        assert mounts[0]["type"] == "volume" and mounts[0]["source"] in volumes, host
    assert (
        services["app"]["volumes"][0]["source"]
        == services["worker"]["volumes"][0]["source"]
    ), f"{host}: app and worker must share the media volume"
template = tomllib.loads((root / "dokploy/template.toml").read_text())
assert template["config"]["domains"][0]["serviceName"] == "app"
cap = yaml.safe_load((root / "caprover/courses.yml").read_text())
names = {v["id"] for v in cap["caproverOneClickApp"]["variables"]} | {
    "$$cap_appname",
    "$$cap_root_domain",
}
assert set(re.findall(r"\$\$cap_\w+", str(cap["services"]))) <= names
assert cap["services"]["$$cap_appname"]["environment"]["SETUP_CODE"] == "$$cap_code"
assert (
    cap["services"]["$$cap_appname-worker"]["caproverExtra"]["notExposeAsWebApp"]
    == "true"
)
for name in ("$$cap_appname", "$$cap_appname-worker"):
    assert cap["services"][name].get("volumes") == [
        "$$cap_appname-media:" + MEDIA
    ], f"caprover: {name} must mount the shared media volume"
sp.run(["helm", "lint", root / "chart"], check=True)
rendered = list(
    yaml.safe_load_all(sp.check_output(["helm", "template", "school", root / "chart"]))
)
claims = {d["metadata"]["name"] for d in rendered if d and d["kind"] == "PersistentVolumeClaim"}
pods = [d["spec"]["template"]["spec"] for d in rendered if d and d["kind"] == "Deployment"]
runtime = [p for p in pods if {"app", "worker"} <= {c["name"] for c in p["containers"]}]
assert len(runtime) == 1, "chart: app and worker must share one pod and its media volume"
claim = {v["name"]: v.get("persistentVolumeClaim", {}).get("claimName") for v in runtime[0]["volumes"]}
for container in runtime[0]["containers"]:
    mounts = [m["name"] for m in container.get("volumeMounts", []) if m["mountPath"] == MEDIA]
    assert len(mounts) == 1, f"chart: {container['name']} must mount the media volume"
    assert claim.get(mounts[0]) in claims, "chart: the media volume must be a persistent claim"


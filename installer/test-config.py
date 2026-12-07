#!/usr/bin/env python3
"""Check the boundary before an install can start containers or create its directory."""

import json
import os
from pathlib import Path
import subprocess as sp
import tempfile
import unittest

kit = Path(__file__).resolve().parent


class InstallConfig(unittest.TestCase):
    def test_rejected_inputs_have_no_side_effects(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "installation"
            for flags in (
                ["--port", "0"],
                ["--port", "65536"],
                ["--version", "latest"],
                ["--domain", "-bad.example"],
                ["--domain", "test.example", "--port", "81"],
                ["--bind-address", "0.0.0.0"],
                ["--owner-email", "incomplete@"],
                ["--owner-email", "name@-invalid.example"],
            ):
                with self.subTest(flags=flags):
                    result = sp.run(
                        [kit / "courses", "install", "--install-dir", root, *flags],
                        capture_output=True,
                    )
                    self.assertEqual(result.returncode, 2)
                    self.assertFalse(root.exists())

    def test_proxy_is_the_only_tls_ingress(self):
        env = dict(
            os.environ,
            RUNTIME_IMAGE="courses-test:fixture",
            DB_PASSWORD="fixture",
            SECRET_KEY="fixture",
            SETUP_CODE="fixture",
            APP_URL="https://courses.example",
            APP_PORT="3000",
            BIND_ADDRESS="127.0.0.1",
            DOMAIN="courses.example",
        )
        config = sp.check_output(
            [
                "docker",
                "compose",
                "-p",
                "courses-config-check",
                "--env-file",
                "/dev/null",
                "-f",
                kit / "compose.yaml",
                "-f",
                kit / "https.yaml",
                "config",
                "--format",
                "json",
            ],
            env=env,
        )
        services = json.loads(config)["services"]
        for name in ("app", "postgres", "worker", "migrate"):
            self.assertFalse(services[name].get("ports"))
        self.assertEqual(
            {(p["host_ip"], p["published"]) for p in services["proxy"]["ports"]},
            {("127.0.0.1", "80"), ("127.0.0.1", "443")},
        )
        self.assertEqual(services["app"]["environment"]["APP_URL"], "https://courses.example")


if __name__ == "__main__":
    unittest.main()

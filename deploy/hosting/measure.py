#!/usr/bin/env python3
"""Measure a running disposable installation from its host. Prints only aggregate readings."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import statistics
import subprocess as sp
import threading
import time
from urllib.request import urlopen


def sample(ids):
    readings = []
    for cid in ids:
        raw = sp.check_output(
            [
                "docker",
                "exec",
                cid,
                "sh",
                "-ec",
                "cat /sys/fs/cgroup/memory.current; awk '/^usage_usec / {print $2}' /sys/fs/cgroup/cpu.stat",
            ],
            text=True,
        )
        mem, cpu = map(int, raw.split())
        readings.append((mem, cpu))
    return sum(r[0] for r in readings), sum(r[1] for r in readings)


def phase(ids, work):
    memory, cpu = sample(ids)
    samples = [memory]
    stopped = threading.Event()

    def observe():
        while not stopped.wait(2):
            samples.append(sample(ids)[0])

    thread = threading.Thread(target=observe)
    start = time.monotonic()
    thread.start()
    try:
        result = work()
    finally:
        stopped.set()
        thread.join()
    memory, final_cpu = sample(ids)
    elapsed = time.monotonic() - start
    samples.append(memory)
    return {
        "seconds": round(elapsed, 1),
        "cpu_cores": round((final_cpu - cpu) / 1e6 / elapsed, 3),
        "median_memory_mib": round(statistics.median(samples) / 2**20),
        "peak_sampled_memory_mib": round(max(samples) / 2**20),
        **(result or {}),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--install-dir", type=Path, required=True)
    parser.add_argument("--idle-seconds", type=int, default=60)
    parser.add_argument("--requests", type=int, default=600)
    parser.add_argument(
        "--output", type=Path, help="Save the aggregate measurements as JSON"
    )
    args = parser.parse_args()
    c = json.loads((args.install_dir / "config.json").read_bytes())
    url = "http://127.0.0.1:" + str(c["port"])
    ids = sp.check_output(
        [
            "docker",
            "ps",
            "-q",
            "--filter",
            "label=com.docker.compose.project=" + c["project"],
        ],
        text=True,
    ).split()
    if len(ids) != 3 or c["domain"] or c["bind"] != "127.0.0.1":
        raise ValueError(
            "Measure a disposable loopback install with app, database and worker."
        )
    routes = ["/en", "/en/courses", "/he/courses", "/api/health/ready"]

    def read(index):
        start = time.monotonic()
        with urlopen(url + routes[index % len(routes)], timeout=15) as res:
            assert res.status == 200
            res.read()
        return time.monotonic() - start

    def load():
        with ThreadPoolExecutor(max_workers=4) as pool:
            times = sorted(pool.map(read, range(args.requests)))
        return {
            "requests": len(times),
            "clients": 4,
            "p95_ms": round(times[int(0.95 * (len(times) - 1))] * 1000),
        }

    for i in range(len(routes)):
        read(i)
    results = {
        "idle": phase(ids, lambda: time.sleep(args.idle_seconds)),
        "load": phase(ids, load),
    }
    if args.output:
        args.output.write_text(json.dumps(results, indent=2) + "\n")
    print(json.dumps(results))


if __name__ == "__main__":
    main()

#!/usr/bin/env bash
# Refuse a tree (or, with --history, a repository's commits) that carries secrets, personal
# details, local paths, private tooling or task-board references. Used by clean-copy.sh; also
# useful on any checkout:  scripts/publish/scan.sh <directory> [--history]
#
# Personal names and private host names are not written here: the private repository keeps them
# in docs/internal/publish-patterns.txt (one regular expression per line), or set PUBLISH_PATTERNS.
set -euo pipefail
dir=${1:?usage: scan.sh <directory> [--history]}
mode=${2:-tree}
root=$(cd "$(dirname "$0")/../.." && pwd)
patterns=${PUBLISH_PATTERNS:-$root/docs/internal/publish-patterns.txt}
python3 - "$dir" "$mode" "$patterns" <<'PY'
import pathlib, re, subprocess, sys

root, mode, private = pathlib.Path(sys.argv[1]), sys.argv[2], pathlib.Path(sys.argv[3])
rules = {
    "secret": [
        r"sk_live_[0-9A-Za-z]{8,}", r"rk_live_[0-9A-Za-z]{8,}", r"whsec_(?!courses_fixture)[0-9A-Za-z]{16,}",
        r"-----BEGIN [A-Z ]*PRIVATE KEY-----", r"\bAKIA[0-9A-Z]{16}\b", r"\bgh[pousr]_[0-9A-Za-z]{30,}",
        r"\bxox[abpr]-[0-9A-Za-z-]{10,}", r"\bAIza[0-9A-Za-z_-]{35}\b", r"\bsk-(?:ant-|proj-)?[0-9A-Za-z_-]{32,}",
    ],
    "e-mail address": [
        # Reserved for documentation and tests (RFC 2606, RFC 6761): example domains and the .test,
        # .invalid, .example and .localhost top-level domains never reach a real person.
        r"[A-Za-z0-9._%+-]+@(?!(?i:(?:[a-z0-9-]+\.)*(?:example(?:\.(?:com|org|net))?|test|invalid|localhost|users\.noreply\.github\.com)\b(?![.-])))"
        r"[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b",
    ],
    "local path": [r"/home/[a-z][a-z0-9_-]*/", r"/Users/[A-Za-z][A-Za-z0-9_-]*/", r"~/dev/", r"C:\\Users\\"],
    "private tooling": [
        r"\bADE\b", r"owner[- ]report", r"TrickTic Memory", r"tricktic-mem", r"remote-session", r"validation_run",
        r"\bpr_wait\b", r"\bboard_(?:move|note|read)", r"run-validation\.py", r"validation-runners", r"k8s-tricktic",
    ],
    "task-board reference": [r"\bTC-\d+\b"],
}
if private.is_file():
    rules["personal detail"] = [l.strip() for l in private.read_text().splitlines() if l.strip() and not l.startswith("#")]
compiled = [(kind, re.compile(p, re.I if kind == "personal detail" else 0)) for kind, ps in rules.items() for p in ps]
# Addresses that are part of third-party texts the project must keep as they are.
allowed = re.compile(r"conduct@|security@|noreply@|@users\.noreply")

def check(where, text):
    found = []
    for n, line in enumerate(text.splitlines(), 1):
        if "publish-scan: allow" in line:
            continue
        for kind, rx in compiled:
            m = rx.search(line)
            if m and not (kind == "e-mail address" and allowed.search(m.group(0))):
                found.append(f"{where}:{n}: {kind}: {m.group(0)[:60]}")
    return found

problems = []
if mode == "--history":
    log = subprocess.run(["git", "-C", str(root), "log", "--format=%an <%ae> %cn <%ce>%n%B"], capture_output=True, text=True, check=True).stdout
    problems += check("commit history", log)
else:
    for path in sorted(root.rglob("*")):
        if not path.is_file() or ".git" in path.relative_to(root).parts:
            continue
        rel = str(path.relative_to(root))
        problems += check("path " + rel, rel)
        if rel.startswith("scripts/publish/"):
            continue  # the scanner and its rules name what they look for
        data = path.read_bytes()
        if b"\0" in data[:4096]:
            continue  # pictures and fonts: their names were checked
        problems += check(rel, data.decode("utf-8", "replace"))
if problems:
    print("Refusing to publish:", *problems, sep="\n  ", file=sys.stderr)
    sys.exit(1)
print(f"Scan clean ({'commit history' if mode == '--history' else root}).")
PY

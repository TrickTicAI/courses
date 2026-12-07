"""Choose the private PR gate using both sides of renames since the merge base."""
import re
import subprocess
import sys


def validation_mode(paths):
    prose = rb"docs/(architecture|decisions|design|product)/[^/]+\.md"
    if paths and all(re.fullmatch(prose, path) for path in paths):
        return "docs"
    return "full"


if __name__ == "__main__":
    base, head = sys.argv[1:]
    changed = subprocess.check_output(
        ["git", "diff", "--name-only", "--no-renames", "-z", f"{base}...{head}", "--"]
    )
    print(validation_mode(changed.rstrip(b"\0").split(b"\0")))

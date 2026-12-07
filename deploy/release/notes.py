#!/usr/bin/env python3
import subprocess as sp
import sys
from pathlib import Path

version = Path("installer/VERSION").read_text().strip()
previous = sys.argv[1] if len(sys.argv) > 1 else ""
rev = previous + "..HEAD" if previous else "HEAD"
print(f"# Courses {version}\n\n## Changes\n")
print(sp.check_output(["git", "log", "--no-merges", "--format=- %s (%h)", rev], text=True).strip())
print("\n## Database migrations\n")
cmd = (
    ["git", "diff", "--name-only", "--diff-filter=A", previous, "HEAD"]
    if previous
    else ["git", "ls-files"]
)
migrations = sp.check_output([*cmd, "--", "drizzle/*/migration.sql"], text=True).splitlines()
print("\n".join("- " + x for x in migrations) or "No new migrations.")
print("\n## Breaking changes\n")
print(Path("deploy/release/breaking.md").read_text().strip())
print("\n## Known limits\n")
print(Path("deploy/release/known-limits.md").read_text().strip())
print("\nBack up before upgrading. See the operations guide in docs/operations/install.md.")
print("\n[TrickTicAI on YouTube](https://www.youtube.com/@TrickTicAI)")

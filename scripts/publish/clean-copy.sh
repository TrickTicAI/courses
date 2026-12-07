#!/usr/bin/env bash
# Make the public copy of this repository: the committed tree of a revision, without private
# maintainer material, as one fresh commit in a new repository at <destination>. It never pushes.
#
#   PUBLISH_REPO=<owner/name> scripts/publish/clean-copy.sh <destination> [revision]
#
# Then review <destination> and push it yourself (docs/internal/maintainer-workflow.md, Publishing).
# Environment: PUBLISH_REPO is the GitHub repository the copy is for (owner/name). Every reference
# to this repository's slug, and its GHCR image name, is rewritten to it; the default keeps the
# private slug. PUBLISH_AUTHOR_NAME and PUBLISH_AUTHOR_EMAIL set the commit's author (defaults to
# the organisation), PUBLISH_PATTERNS names an extra file of personal-detail patterns to refuse.
set -euo pipefail
die() { printf 'clean-copy: %s\n' "$1" >&2; exit 1; }
root=$(cd "$(dirname "$0")/../.." && pwd)
dest=${1:?usage: clean-copy.sh <destination> [revision]}
revision=${2:-HEAD}
here=$root/scripts/publish
[[ ! -e $dest ]] || die "$dest already exists; choose a new directory"
# Assembled from parts so that this script is not itself rewritten in the copy.
private_repo=TrickTicAI/tricktic
private_repo+=-courses
publish_repo=${PUBLISH_REPO:-$private_repo}
[[ $publish_repo =~ ^[A-Za-z0-9][A-Za-z0-9-]*/[A-Za-z0-9._-]+$ ]] ||
  die "PUBLISH_REPO must be owner/name, not '$publish_repo'"
commit=$(git -C "$root" rev-parse --verify "$revision^{commit}")

mkdir -p "$dest"
git -C "$root" archive "$commit" | tar -x -C "$dest"

# 1. Paths that exist only for the private repository's maintainers and infrastructure.
while read -r path; do
  [[ -z $path || $path == \#* ]] && continue
  rm -rf -- "${dest:?}/$path"
done < "$here/private-paths.txt"

# 2. Public replacements: the contributor CI, release and website workflows on GitHub-hosted runners
#    that the private, self-hosted ones stand in for.
install -D -m 0644 "$dest/deploy/public-ci-events.yml" "$dest/.github/workflows/public-ci-events.yml"
install -D -m 0644 "$dest/deploy/public-release.yml" "$dest/.github/workflows/release.yml"
install -D -m 0644 "$dest/deploy/public-website.yml" "$dest/.github/workflows/website.yml"
rm -f -- "$dest/deploy/public-ci-events.yml" "$dest/deploy/public-release.yml" "$dest/deploy/public-website.yml"

# 3. Private blocks inside public files (maintainer pointers and the task board's instructions).
python3 - "$dest" <<'PY'
import pathlib, re, sys
root = pathlib.Path(sys.argv[1])
blocks = re.compile(
    r"[ \t]*<!-- (private|remote-session-board):start -->.*?<!-- \1:end -->[ \t]*\n?", re.S
)
for path in root.rglob("*"):
    if path.is_file() and path.suffix in {".md", ".txt", ".yml", ".yaml", ".json", ".ts", ".tsx", ".mjs", ".sh", ""}:
        try:
            text = path.read_text()
        except UnicodeDecodeError:
            continue
        cleaned = blocks.sub("", text)
        if cleaned != text:
            path.write_text(cleaned.rstrip("\n") + "\n")
PY

# 4. Point every reference at the publishing repository: the installer's trust root, the update
#    check, the outbound guard, docs, issue templates, package metadata and the GHCR image name.
python3 - "$dest" "$private_repo" "$publish_repo" <<'PY'
import pathlib, re, sys
root, old, new = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
# The slug in any case, not followed by more of a repository name: "<slug>-rehearsal" is another
# repository, "<slug>.git" is this one. Lower-case occurrences (GHCR image names) stay lower-case.
slug = re.compile(re.escape(old) + r"(?![A-Za-z0-9_-])", re.I)
changed, remaining = 0, []
for path in sorted(root.rglob("*")):
    if not path.is_file() or path.is_symlink():
        continue
    data = path.read_bytes()
    if b"\0" in data[:4096]:
        continue
    try:
        text = data.decode()
    except UnicodeDecodeError:
        continue
    if old != new:
        out = slug.sub(lambda m: new.lower() if m.group(0).islower() else new, text)
        if out != text:
            path.write_text(out)
            changed += 1
            text = out
    if old.lower() != new.lower() and slug.search(text):
        remaining.append(str(path.relative_to(root)))
if remaining:
    sys.exit("clean-copy: still naming " + old + ": " + ", ".join(remaining))
print(f"Repository references point at {new} ({changed} files rewritten).")
PY

# 5. Nothing private may remain: secrets, personal details, local paths and private tooling.
"$here/scan.sh" "$dest"

# 6. One fresh commit, no history.
git -C "$dest" init -q -b main
git -C "$dest" add -A
GIT_AUTHOR_NAME=${PUBLISH_AUTHOR_NAME:-TrickTicAI} \
  GIT_AUTHOR_EMAIL=${PUBLISH_AUTHOR_EMAIL:-TrickTicAI@users.noreply.github.com} \
  GIT_COMMITTER_NAME=${PUBLISH_AUTHOR_NAME:-TrickTicAI} \
  GIT_COMMITTER_EMAIL=${PUBLISH_AUTHOR_EMAIL:-TrickTicAI@users.noreply.github.com} \
  git -C "$dest" -c commit.gpgsign=false commit -q -m "TrickTic Courses"
[[ $(git -C "$dest" rev-list --count HEAD) == 1 ]] || die 'expected exactly one commit'
"$here/scan.sh" "$dest" --history
# The same secret scanner the public repository's CI runs, when it is installed here.
if command -v gitleaks >/dev/null; then gitleaks git "$dest" --redact --no-banner --log-level warn; fi
printf 'Clean copy of %s for %s ready in %s (%s files, one commit). Nothing was pushed.\n' \
  "${commit:0:12}" "$publish_repo" "$dest" "$(git -C "$dest" ls-files | wc -l)"

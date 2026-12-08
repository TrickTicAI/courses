#!/usr/bin/env bash
# Publish the release assets to the repository's GitHub release.
# The private release keeps the defaults: TrickTicAI/courses, which must be private, so
# all assets stay under the private repository's release access controls. The public release
# workflow sets COURSES_RELEASE_REPO=$GITHUB_REPOSITORY and the visibility it expects (public, or
# private for a rehearsal) so assets never land in a repository of the wrong visibility.
set -euo pipefail
repo=${COURSES_RELEASE_REPO:-TrickTicAI/courses}
visibility=${COURSES_RELEASE_VISIBILITY:-private}
out=$(realpath "${1:?release assets directory}")
[[ $visibility == private || $visibility == public ]] || { echo 'COURSES_RELEASE_VISIBILITY must be private or public.' >&2; exit 1; }
[[ $(gh api "repos/$repo" --jq .visibility) == "$visibility" ]] || { echo "A $visibility repository is required." >&2; exit 1; }
version=$(cat installer/VERSION)
[[ $version == "$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["version"])' "$out/manifest.json")" ]]
tag="v$version"
head=$(git rev-parse HEAD)
previous=$(git tag --merged HEAD --list 'v[0-9]*' --sort=-v:refname | awk -v current="$tag" '$0!=current && !seen++ {print}')
python3 deploy/release/notes.py "$previous" > "$out/notes.md"
fingerprint=$(sha256sum "$out/manifest.json" | cut -d' ' -f1)
message=$(printf 'Courses %s\nmanifest-sha256 %s' "$tag" "$fingerprint")
# Refuse to mutate a published release. Upload the draft before exposing its tag.
if gh release view "$tag" --repo "$repo" --json isDraft >/dev/null 2>&1; then
  [[ $(gh release view "$tag" --repo "$repo" --json isDraft,targetCommitish --jq '[.isDraft,.targetCommitish]|@tsv') == "$(printf 'true\t%s' "$head")" ]]
else
  gh release create "$tag" --repo "$repo" --target "$head" --draft --title "Courses $tag" --notes-file "$out/notes.md"
fi
# Checksums of the release files, so the install command needs no GitHub API request.
( cd "$out" && sha256sum courses-installer.pyz manifest.json courses.oci.tar runtime-amd64.tar.gz runtime-arm64.tar.gz > SHA256SUMS )
# Upload explicitly approved files only.
gh release upload "$tag" --repo "$repo" --clobber "$out"/{courses-installer.pyz,manifest.json,courses.oci.tar,runtime-amd64.tar.gz,runtime-arm64.tar.gz,SHA256SUMS}
if existing=$(gh api "repos/$repo/git/ref/tags/$tag" --jq .object.sha 2>/dev/null); then
  [[ $(gh api "repos/$repo/git/tags/$existing" --jq .message) == "$message" ]]
  [[ $(gh api "repos/$repo/git/tags/$existing" --jq .object.sha) == "$head" ]]
else
  object=$(gh api -X POST "repos/$repo/git/tags" -f tag="$tag" -f message="$message" -f object="$head" -f type=commit --jq .sha)
  gh api -X POST "repos/$repo/git/refs" -f ref="refs/tags/$tag" -f sha="$object" --silent
fi
release_flags=(--draft=false)
if [[ $version == *-* ]]; then release_flags+=(--prerelease); fi
gh release edit "$tag" --repo "$repo" "${release_flags[@]}" --notes-file "$out/notes.md"

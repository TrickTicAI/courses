# Install TrickTic Courses with your agent

TrickTic Courses installs on your own Linux server with one command. You can
run it yourself, or give this page to your AI coding agent (for example Claude
Code or Codex) on the server and let it run the steps. The installer prints a
one-time setup code; the school's owner then finishes the setup in the
browser.

## What you need

- A Linux server (amd64 or arm64) with Docker Engine and Docker Compose v2.24
  or newer. The user who installs needs Docker access.
- Python 3.9 or newer, `curl` and, recommended, `git` (the installer reads the
  release tag with it instead of GitHub's rate-limited API).
- Optional: a recent [GitHub CLI](https://cli.github.com/) (`gh`), signed in
  with `gh auth login`. Without it the release is downloaded over HTTPS and
  every file is checked against the digests the release tag pins; with it the
  installer also verifies the release's signed build record.
- For HTTPS: a domain name whose DNS points to the server, and ports 80 and 443
  open. Without a domain, the school listens on the server's loopback address.

## Choose the options

Set these environment variables before running the command:

| Variable | Meaning |
| --- | --- |
| `COURSES_VERSION` | Required. The exact release number from the [Releases page](https://github.com/TrickTicAI/courses/releases), without the leading `v` (release "Courses v0.1.2" is `0.1.2`). To use the latest release: `COURSES_VERSION=$(curl -fsSLo /dev/null -w '%{url_effective}' https://github.com/TrickTicAI/courses/releases/latest \| sed 's#.*/v##')`. |
| `COURSES_DOMAIN` | A domain name for automatic HTTPS (for example `courses.example.com`). |
| `COURSES_INSTALL_DIR` | An absolute install directory. The default is `$HOME/tricktic-courses`. An existing directory must belong to you and have mode 0700. |
| `COURSES_OWNER_EMAIL` | Locks the setup wizard to this owner e-mail address. |
| `COURSES_BIND_ADDRESS`, `COURSES_PORT` | Address and port for a plain HTTP service without a domain. The address must be loopback or private (LAN or tailnet). The defaults are `127.0.0.1` and `3000`, so the setup address is `http://127.0.0.1:3000/en/setup`. |
| `GITHUB_TOKEN` | Optional, rarely needed. Without `git` on the server, the installer asks GitHub's API for the release tag, which allows 60 anonymous requests an hour per address; any GitHub token raises that limit. |

Each variable also has a flag on `install`, for example `--domain`,
`--bind-address`, `--port`, `--install-dir` and `--owner-email`.

## Install

Run the following command from a shell. It downloads the installer for the
pinned release and checks its checksum. The installer then verifies the
release manifest and the image digests before it loads the pre-built image.

<!-- install-command -->
```sh
( set -eu
  : "${COURSES_VERSION:?set COURSES_VERSION to the release number}"
  src=$(mktemp -d)
  trap 'rm -rf -- "$src"' EXIT
  if gh auth status >/dev/null 2>&1; then
    gh release download "v$COURSES_VERSION" --repo TrickTicAI/courses --pattern courses-installer.pyz --dir "$src"
    checksum=$(gh release view "v$COURSES_VERSION" --repo TrickTicAI/courses --json assets --jq '.assets[] | select(.name=="courses-installer.pyz") | .digest')
  else
    for file in courses-installer.pyz SHA256SUMS; do
      curl -fsSL --proto =https -o "$src/$file" "https://github.com/TrickTicAI/courses/releases/download/v$COURSES_VERSION/$file"
    done
    checksum=$(awk '$2 == "courses-installer.pyz" {print $1}' "$src/SHA256SUMS")
  fi
  ( cd "$src" && printf '%s  courses-installer.pyz\n' "${checksum#sha256:}" | sha256sum --check --status )
  python3 "$src/courses-installer.pyz" install --version "$COURSES_VERSION"
)
```


Running the command again resumes the same installation.

When it finishes, the installer prints the setup address and the one-time
setup code. Give the code to the person who will own the school, privately.
Keep the terminal output out of shared logs. They open the address, enter the
code and create the owner account. Mail, payments and Google sign-in are
configured in the browser; see [Set up your school](../guide/setup.md).

## Check health

Check the running services and their recent logs:

<!-- health-command -->
```sh
"${COURSES_INSTALL_DIR:-$HOME/tricktic-courses}/courses" health
```


Exit status 0 means success, 2 means invalid configuration or release
metadata, 3 means a required program or file is missing, 4 means a Docker,
network, signature or filesystem operation failed, and 5 means a health check
failed.

Next: [Operations](../operations/install.md) covers updates, backups, restore
and moving servers.

[TrickTicAI on YouTube](https://www.youtube.com/@TrickTicAI)

For a managed container host or Kubernetes, see [hosting templates](hosting.md).

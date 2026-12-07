#!/usr/bin/env bash
# The stranger's journey on the built image. For each language, the real installer creates a
# fresh school from a release bundle of the image; a Playwright container then walks it in a
# browser: setup wizard with the printed code, payments in test mode, a course with a quiz, a
# visitor's purchase with a coupon, study, certificate and refund. The keyboard, accessibility
# and load-time suites run afterwards against the same, now populated, installation. Both
# languages run at the same time, each against its own installation.
#
#   tests/e2e/run.sh                                   # build the image, both languages
#   E2E_IMAGE=courses-runtime tests/e2e/run.sh         # bundle an image built already (CI)
#   E2E_BUNDLE=dir E2E_LOCALES=he tests/e2e/run.sh     # reuse a bundle from deploy/release/test-bundle.sh
#   E2E_KEEP=1 E2E_ARGS='--project journey' ...        # keep the installations for a look afterwards
#   E2E_ATTACH=<compose project> E2E_LOCALES=en E2E_ARGS='--project accessibility --no-deps' ...
#                                                      # rerun suites on a kept, already-walked school
#
# Results (JUnit, screenshots, load-time measurements) go to $E2E_RESULTS/<locale>.
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
results=${E2E_RESULTS:-$root/test-results/e2e}
read -r -a locales <<< "${E2E_LOCALES:-en he}"
image=mcr.microsoft.com/playwright:v1.65.1-noble
cleanup() {
  status=$?
  local projects=()
  [[ -f $work/projects ]] && mapfile -t projects < "$work/projects"
  if [[ -n ${E2E_KEEP:-} ]]; then echo "Kept installations: ${projects[*]} (remove with docker compose -p <name> down -v)"; return; fi
  for project in "${projects[@]}"; do
    if (( status != 0 )); then docker compose -p "$project" logs --no-color --tail=60 app worker migrate || true; fi
    docker compose -p "$project" down --remove-orphans >/dev/null 2>&1 || true
    docker volume ls -q --filter "label=com.docker.compose.project=$project" | xargs -r docker volume rm >/dev/null
  done
  rm -rf -- "$work"
}
trap cleanup EXIT

# A release bundle of the candidate image, the way deploy/release/test-bundle.sh makes one.
bundle=${E2E_BUNDLE:-}
if [[ -n ${E2E_ATTACH:-} ]]; then
  bundle=none
elif [[ -z $bundle ]]; then
  bundle=$work/bundle
  if [[ -n ${E2E_IMAGE:-} ]]; then
    mkdir -p "$bundle"
    arch=$(docker version --format '{{.Server.Arch}}')
    docker image inspect "$E2E_IMAGE" -f '{{.Id}}' > "$bundle/image-$arch.id"
    docker save "$(cat "$bundle/image-$arch.id")" | gzip -1 > "$bundle/runtime-$arch.tar.gz"
    python3 "$root/deploy/release/manifest.py" "$bundle" "$arch" --kit "$root/installer" >/dev/null
  else
    "$root/deploy/release/test-bundle.sh" "$root" "$root/installer" "$bundle" >/dev/null
  fi
fi
if [[ $bundle != none ]]; then
  export COURSES_BUNDLE=$bundle
  COURSES_MANIFEST_SHA256=$(sha256sum "$bundle/manifest.json" | cut -d' ' -f1)
  COURSES_VERSION=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["version"])' "$bundle/manifest.json")
  export COURSES_MANIFEST_SHA256 COURSES_VERSION
fi

# One language: install (or attach), then run every suite against that school.
walk() {
  local locale=$1 out=$results/$1 project port setup_url code
  if [[ -n ${E2E_ATTACH:-} ]]; then
    project=$E2E_ATTACH
    port=$(docker inspect "$(docker compose -p "$project" ps -q app)" \
      --format '{{range .Config.Env}}{{println .}}{{end}}' | sed -n 's/^PORT=//p')
    setup_url=http://127.0.0.1:$port/en/setup code=attached
  else
    local home=$work/$locale
    port=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
    # The one command a stranger runs (with the candidate bundle instead of a published release).
    COURSES_INSTALL_DIR=$home COURSES_PORT=$port COURSES_BIND_ADDRESS=127.0.0.1 \
      COURSES_TEST_STRIPE_ORIGIN=http://stripe-fixture:4242 \
      "$root/installer/courses" install > "$work/install-$locale.log"
    setup_url=$(sed -n 's/^Setup address: //p' "$work/install-$locale.log")
    code=$(sed -n 's/^One-time setup code: //p' "$work/install-$locale.log")
    project=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["project"])' "$home/config.json")
    echo "$project" >> "$work/projects"
    [[ -n $setup_url && -n $code ]] || { echo "The installer printed no setup address or code" >&2; return 1; }
    rm -rf -- "$out"
  fi
  mkdir -p "$out"
  # The browser joins the installation's private network as the Stripe test double's host and
  # forwards the printed loopback address to the app (tests/e2e/lib/forward.ts).
  play() {
    local name=${1%.xml}
    docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
      --network "${project}_default" --network-alias stripe-fixture \
      -e CI=true -e E2E_LOCALE="$locale" -e E2E_SETUP_URL="$setup_url" -e SETUP_CODE="$code" \
      -e E2E_UPSTREAM="app:$port" -e E2E_OUTPUT=/tmp/e2e -e PLAYWRIGHT_JUNIT_OUTPUT_FILE="/tmp/e2e/$1" \
      -v "$root:/workspace:ro" -v "$out:/tmp/e2e" -w /workspace "$image" \
      node node_modules/@playwright/test/cli.js test -c tests/e2e/playwright.config.ts \
      --output="/tmp/e2e/artifacts${name#junit}" "${@:2}"
  }
  if [[ -n ${E2E_ARGS:-} ]]; then
    # shellcheck disable=SC2086 # E2E_ARGS is a list of Playwright options
    play junit.xml $E2E_ARGS
    return
  fi
  local status=0
  play junit.xml --project journey --project keyboard --project accessibility || status=$?
  # Load time last and alone, so nothing else slows the school while it is measured.
  play junit-load-time.xml --project load-time --no-deps || status=$?
  if [[ $locale == en && -f "$out/state.json" ]]; then
    # Exercise the second RTL language against the same installed school and signed-in users.
    local english_out=$out
    locale=ar
    out=$results/ar
    mkdir -p "$out"
    cp "$english_out/state.json" "$english_out"/session-*.json "$out/"
    play junit-accessibility.xml --project accessibility --no-deps || status=$?
    play junit-load-time.xml --project load-time --no-deps || status=$?
  fi
  return "$status"
}

pids=()
for locale in "${locales[@]}"; do
  walk "$locale" > >(sed -u "s/^/[$locale] /") 2>&1 &
  pids+=($!)
done
status=0
for pid in "${pids[@]}"; do wait "$pid" || status=1; done
exit "$status"

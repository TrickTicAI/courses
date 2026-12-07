#!/usr/bin/env bash
set -euo pipefail
source scripts/ci/timing.sh
export COMPOSE_PROJECT_NAME="courses-tc-${GITHUB_RUN_ID:-$$}-${GITHUB_RUN_ATTEMPT:-1}"
export DATABASE_URL=postgres://courses:local-courses@postgres:5432/courses APP_URL=http://localhost:3000
SECRET_KEY=$(node -p "require('crypto').randomBytes(32).toString('hex')")
export SECRET_KEY
# The installer's one-time code for the browser journey's setup wizard.
SETUP_CODE=$(node -p "require('crypto').randomBytes(16).toString('hex')")
export SETUP_CODE
# The owner the setup journey creates; later feature journeys sign in as this owner.
export E2E_OWNER_EMAIL=owner@courses.test
E2E_OWNER_PASSWORD=$(node -p "require('crypto').randomBytes(16).toString('hex')")
export E2E_OWNER_PASSWORD
stack=(docker compose -f docker-compose.yml -f docker-compose.ci.yml)
artifacts=$(mktemp -d)
cleanup() {
  status=$?
  if (( status != 0 )); then "${stack[@]}" logs --tail=60 app worker migrate; fi
  "${stack[@]}" down --volumes --remove-orphans
  rm -rf -- "$artifacts"
}
trap cleanup EXIT
# The browser hosts a disposable SMTP capture on the private Compose network.
export TC_MAIL_FIXTURE_DIR="$artifacts/mail"
mkdir -p "$TC_MAIL_FIXTURE_DIR"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=stripe-fixture' \
  -addext 'subjectAltName=DNS:stripe-fixture,IP:127.0.0.1' \
  -keyout "$TC_MAIL_FIXTURE_DIR/key.pem" -out "$TC_MAIL_FIXTURE_DIR/cert.pem" 2>/dev/null
phase "Build images" "${stack[@]}" build app integration
phase "Start healthy stack" "${stack[@]}" up -d --no-build --wait --wait-timeout 160 app
# Compare actual DDL from the migrated database with a fresh schema-only export.
pg=("${stack[@]}" exec -T postgres)
"${pg[@]}" createdb -U courses courses_expected
# drizzle-kit exits before a pipe drains, cutting the export at 8 KiB; go through a file.
node node_modules/drizzle-kit/bin.js export --config drizzle.config.ts > "$artifacts/export.sql"
"${pg[@]}" psql -Xq -v ON_ERROR_STOP=1 -U courses -d courses_expected < "$artifacts/export.sql"
for database in courses courses_expected; do
  "${pg[@]}" pg_dump -U courses --schema-only --schema=public --no-owner --no-acl \
    --restrict-key=coursesvalidation "$database" > "$artifacts/$database.sql"
done
diff -u "$artifacts/courses_expected.sql" "$artifacts/courses.sql"
# Keep each report after Compose removes the container. The launcher consumes its
# own copy for CI incidents, while GitHub uploads the workspace copy.
results="$PWD/test-results/$COMPOSE_PROJECT_NAME"
mkdir -p "$results"
run_phase() {
  local phase=$1 status=0
  shift
  local phase_dir="$results/$phase"
  mkdir "$phase_dir"
  phase "$phase" "${stack[@]}" run --no-deps --rm -T -v "$phase_dir:/tmp/ci-results" "$@" || status=$?
  if [[ ! -s "$phase_dir/junit.xml" ]]; then
    echo "Missing JUnit report for $phase" >&2
    if (( status == 0 )); then status=1; fi
  fi
  if [[ -n ${RS_TEST_RESULTS_DIR:-} ]]; then
    mkdir -p "$RS_TEST_RESULTS_DIR/$phase" "$RS_TEST_RESULTS_DIR/.status"
    if [[ -s "$phase_dir/junit.xml" ]]; then
      cp "$phase_dir/junit.xml" "$RS_TEST_RESULTS_DIR/$phase/"
    fi
    printf '{"check":"%s","exit_code":%d,"ran_tests":true}\n' "$phase" "$status" \
      > "$RS_TEST_RESULTS_DIR/.status/$phase.json"
  fi
  return "$status"
}
run_phase integration integration
run_phase worker-smoke -e DATABASE_URL -e APP_URL -e SECRET_KEY integration \
  node --import tsx --test --test-reporter=spec --test-reporter-destination=stdout \
  --test-reporter=junit --test-reporter-destination=/tmp/ci-results/junit.xml scripts/ci/worker-smoke.ts
# --use-aliases: the app reaches the Stripe test double in the browser container as stripe-fixture.
run_phase browser --use-aliases browser

# The stranger's journey, keyboard, accessibility (WCAG 2.2 AA, both themes) and load-time
# budgets, in English and Hebrew, each on a fresh school the real installer makes from this image.
e2e_status=0
E2E_IMAGE="$COMPOSE_PROJECT_NAME-runtime" E2E_RESULTS="$results/e2e" phase "Fresh installs and budget tests" tests/e2e/run.sh || e2e_status=$?
for report in "$results"/e2e/*/junit*.xml; do
  locale=$(basename "$(dirname "$report")")
  name=$(basename "$report" .xml)
  phase=e2e-$locale${name#junit}
  mkdir -p "$results/$phase" && cp "$report" "$results/$phase/junit.xml"
  if [[ -n ${RS_TEST_RESULTS_DIR:-} ]]; then
    mkdir -p "$RS_TEST_RESULTS_DIR/$phase" "$RS_TEST_RESULTS_DIR/.status"
    cp "$report" "$RS_TEST_RESULTS_DIR/$phase/junit.xml"
    printf '{"check":"%s","exit_code":%d,"ran_tests":true}\n' "$phase" "$e2e_status" > "$RS_TEST_RESULTS_DIR/.status/$phase.json"
  fi
done
exit "$e2e_status"

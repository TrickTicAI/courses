# Contributing to TrickTic Courses

Thank you for helping. This page explains how to run the project locally, which
checks to run and what a good pull request looks like. Coding agents should
also read [AGENTS.md](AGENTS.md).

## Before you start

- For a bug, search the issues first, then open one with the bug report form.
- For a new feature or a larger change, open a feature request first so we can
  agree on the approach before you write code.
- Report security problems privately, as [SECURITY.md](SECURITY.md) describes.
  Do not open a public issue for them.
- Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Set up

You need:

- Node.js at the exact version in [`.node-version`](.node-version).
- pnpm at the exact version in the `packageManager` field of
  [`package.json`](package.json). One way to install it:

  ```sh
  npm install --global "$(node -p 'require("./package.json").packageManager')"
  ```

- Docker, for a local PostgreSQL 18 and for the full CI gate.

Install the dependencies and generate the module registries:

```sh
pnpm install --frozen-lockfile
pnpm generate
```

## Run the app locally

Start a disposable PostgreSQL 18 on loopback:

```sh
docker run -d --name courses-postgres -p 127.0.0.1:5432:5432 \
  -e POSTGRES_USER=courses -e POSTGRES_PASSWORD=local-courses -e POSTGRES_DB=courses \
  postgres:18-alpine
```

Export the bootstrap settings, apply the migrations, then run the worker and
the app in two terminals with the same environment:

```sh
export DATABASE_URL=postgres://courses:local-courses@127.0.0.1:5432/courses
export APP_URL=http://localhost:3000
export SECRET_KEY="$(openssl rand -hex 32)"   # keep it: it encrypts stored secrets
export SETUP_CODE="$(openssl rand -hex 16)"   # the one-time code for the setup wizard
pnpm migrate
pnpm worker    # first terminal
pnpm dev       # second terminal
```

Open <http://localhost:3000/en/setup> (or `/he/setup`), enter your
`SETUP_CODE` and create the owner account. The API description is at
<http://localhost:3000/api/openapi.json>.

`docker compose up --build -d --wait` with a filled-in `.env` (copy
[`.env.example`](.env.example)) runs the production image with its migration
job and worker instead. See [local recovery](docs/operations/local-dev-recovery.md)
when that stack does not become healthy.

## Checks

Run the checks that cover your change before you open a pull request:

| Check | Command |
| --- | --- |
| Lint, including module import boundaries | `pnpm lint` |
| Types | `pnpm typecheck` |
| Unit tests | `pnpm test:unit` |
| One unit test file | `pnpm exec vitest run --project unit <file>` |
| Integration tests (real PostgreSQL) | `TEST_DATABASE_URL=postgres://courses:local-courses@127.0.0.1:5432/courses pnpm test:integration` |
| Migration drift | `pnpm db:drift` |
| Design tokens | `node platform/ui/scripts/check-design-tokens.mjs` |
| Design system gallery (Docker) | `pnpm --filter @platform/ui test:gallery` |
| Third-party licences | `node scripts/ci/licenses.mjs` |
| Everything CI runs, including browser journeys (Docker) | `scripts/ci/check.sh` |

Integration tests need a PostgreSQL user that can create databases. The
harness creates a template database, clones it for each test file and drops its
databases when it finishes.

The browser journeys in `tests/browser` run in both languages against the
production image, inside the isolated Docker Compose project that
`scripts/ci/stack.sh` starts (`scripts/ci/check.sh` calls it). They use a local
Stripe test double, so no Stripe account is needed.

Tests must not depend on the speed of the machine: no wall-clock assertions,
fixed ports or fixed sleeps.

## How the code is organised

- Features live in `modules/<id>`. Follow the
  [module contract](docs/architecture/modules.md) and copy `modules/sample`.
- Build screens only from `@platform/ui`, as
  [building screens](docs/design/building-screens.md) describes.
- Add every visible string to both `messages/en.json` and `messages/he.json`,
  and check the screen right to left in Hebrew.
- Change the database with `pnpm db:generate --name <module>_<change>` after
  rebasing on `main`, and commit the generated `drizzle/` folder.
- The [architecture guide](docs/architecture/README.md) and the
  [decision records](docs/decisions/README.md) explain the platform.

## Commits and pull requests

- Branch from `main` and open the pull request against `main`.
- Keep each pull request to one change. Split unrelated fixes.
- Write commit messages in the imperative, with a short summary line (for
  example "Show the coupon discount on the order page"). Explain why in the
  body when it is not obvious.
- Fill in the pull request template: what changed, why, and how you tested
  it, including screenshots in both languages for visible changes.
- Add or update tests and documentation with the change.
- Do not commit `.env` files, credentials, customer data, generated registries
  (`*.gen.ts`) or local databases.
- The **Validate** check must pass. A maintainer reviews and merges.

You keep the copyright to your contribution. By submitting it, you license it
under the [Apache License 2.0](LICENSE), as section 5 of the licence describes.
A Developer Certificate of Origin sign-off (`Signed-off-by`) is not required.

# TrickTic Courses

Guide for contributors and coding agents. TrickTic Courses is a self-hosted
course platform in a pnpm workspace. One Next.js 16 application serves the
pages and a Hono API on the same origin. PostgreSQL stores everything,
including background jobs. Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup and
pull requests, and the README closest to the code you change.

## Layout

| Path | Contents |
| --- | --- |
| `apps/web` | The deployable Next.js app: locale layouts, thin page re-exports and the Hono mount |
| `platform/` | Shared spine: auth, database, settings, HTTP, jobs, email, i18n, frames and tests |
| `platform/ui` | The design system `@platform/ui` and its gallery |
| `modules/<id>` | One feature each: schema, routes, jobs, settings, screens, messages and tests |
| `drizzle/` | Committed migrations and schema snapshots |
| `installer/`, `deploy/release/` | The self-hosting installer and release packaging |
| `tests/` | Platform tests and Playwright browser journeys |

## Build and test

Use Node from `.node-version` and pnpm from `packageManager` in `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm generate          # module registries; rerun after adding or renaming module files
pnpm lint
pnpm typecheck
pnpm test:unit
TEST_DATABASE_URL=postgres://... pnpm test:integration   # disposable PostgreSQL with CREATEDB
pnpm db:drift
scripts/ci/check.sh    # the full CI gate, including Docker and browser journeys
```

Run a single test with `pnpm exec vitest run --project unit <file>` or
`--project integration`. Tests must not depend on host speed: no wall-clock
assertions, fixed ports or fixed sleeps.

## Module contract

Each feature lives in `modules/<id>` and follows the
[module contract](docs/architecture/modules.md). Copy `modules/sample` to
start. Import another module only through its public `index.ts`; lint enforces
the boundary. Put protected endpoints in `server/admin.ts`, which mounts under
the central admin role guard. Use the Better Auth session, never your own
cookies. Enqueue jobs with `enqueue(tx, ...)` inside the same transaction as
the write that needs them.

## Design system

Build every screen from `@platform/ui` as
[building screens](docs/design/building-screens.md) describes. Do not write
literal colours, sizes or one-off styles in `apps`, `modules` or `platform`;
`node platform/ui/scripts/check-design-tokens.mjs` fails on them in CI.

## Languages

Every user-visible string goes in `messages/en.json` and `messages/he.json`
with identical keys; `pnpm generate` checks parity. Hebrew pages render right
to left, so use logical properties (`start`/`end`, not `left`/`right`) and check
each screen in both languages. Emails ship in both languages with matching
`lang` and `dir`.

## Migrations

Change `db/schema.ts`, rebase on `main`, then run
`pnpm db:generate --name <module>_<change>` and commit the new `drizzle/`
folder. Run `pnpm db:drift`. Never edit a migration that has been released. If
your unreleased migration conflicts after a rebase, delete it and generate it
again. Apply migrations only to a database meant for your work.

## Rules

- Keep customer data, credentials, `.env` files, generated registries
  (`*.gen.ts`) and local databases out of commits.
- Keep pull requests focused, and describe how you tested them.
- Report security problems privately, as [SECURITY.md](SECURITY.md) describes.

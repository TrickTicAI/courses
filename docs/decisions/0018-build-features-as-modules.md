# 0018 Build features as modules

Status: Accepted, 2026-12-01. Supersedes [0004](0004-build-access-first-mvp.md).

## Context

Several people and agents build features at the same time. Without clear
ownership, they edit the same files and collide.

## Decision

Each feature is a folder `modules/<id>` with a fixed shape: a manifest
(`module.ts`), public and admin routers, a service, tables, jobs, namespaced
settings, English and Hebrew messages, screens, e-mails, tests and a public
`index.ts`. `pnpm generate` builds typed registries from the manifests. Other
modules import a module only through its `index.ts`, which lint enforces. Pages
are thin re-exports in the module's route group under `apps/web`. Screens are
built only from the `@platform/ui` design system. The
[module contract](../architecture/modules.md) is the reference.

## Consequences

- A new feature rarely touches shared files.
- Settings keys, job names and navigation paths are checked for collisions.
- Generated registries are not committed.

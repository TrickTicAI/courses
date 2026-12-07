# 0016 Use PostgreSQL 18 and Drizzle migrations

Status: Accepted, 2026-12-01. Supersedes [0003](0003-use-postgresql-and-drizzle.md).

## Context

Accounts, courses, progress, orders, settings and jobs are relational data
that must stay consistent across upgrades of self-hosted installations.

## Decision

PostgreSQL 18 is the only database. Each module declares its tables in
`db/schema.ts` with Drizzle ORM. Migrations are generated with Drizzle Kit and
committed under `drizzle/`. A one-shot migration process applies them under an
advisory lock. The app reports not ready, and answers 503, while the database
history differs from the migrations it was built with. Settings live in the
database too; secret settings are encrypted with AES-256-GCM using a key
derived from `SECRET_KEY`.

## Consequences

- A released migration is never edited; changes go forward.
- CI checks for drift between the schema and the migrations.
- A backup is one database dump plus the bootstrap configuration with the
  encryption key.

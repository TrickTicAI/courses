# 0023 Self-host with a pinned installer and a one-time setup code

Status: Accepted, 2026-12-01.

## Context

Schools run the software on their own servers, often with the help of an AI
coding agent rather than an operations team. The install must be one command,
safe to repeat, and must not expose an unclaimed admin account.

## Decision

Each release publishes a Python installer (`courses-installer.pyz`), pre-built
Linux amd64 and arm64 images and a manifest with their digests. One documented
command downloads the installer for a pinned version, checks its checksum, and
the installer verifies the manifest and image digests before loading the
image. The installation is one Docker Compose project with PostgreSQL 18, the
migration job, the worker and the app; with a domain, Caddy serves HTTPS with
automatic certificates. The installer creates the secrets and a one-time setup
code; the owner claims the school in the browser with that code and configures
everything else there. The same tool checks health, backs up, restores and
updates with an automatic backup.

## Consequences

- Nothing is configured by editing files after the install.
- The setup code is a credential; it works once.
- Upgrades follow migrations forward; rollback means restoring a backup.

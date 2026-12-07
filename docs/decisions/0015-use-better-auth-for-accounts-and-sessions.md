# 0015 Use Better Auth for accounts and sessions

Status: Accepted, 2026-12-01. Supersedes [0005](0005-use-local-credentials-first.md) and [0006](0006-use-secure-api-owned-cookie-sessions.md).

## Context

Accounts need password sign-in, e-mail confirmation, password reset, optional
Google sign-in, rate limits and roles. Writing and maintaining that by hand is
risky.

## Decision

Use Better Auth with its Drizzle adapter. It stores users, accounts, sessions,
verification records and rate limits in PostgreSQL. Sessions are same-origin
HttpOnly cookies. Roles are `owner`, `admin` and `learner`; a central guard
checks the session on every `/api/admin/*` request. Google sign-in turns on when
the owner saves a client ID and secret in the settings. Account e-mails go
through the platform job queue.

## Consequences

- Pages and API read the same session from the same database.
- New accounts are learners. The setup module creates the first owner.
- Role changes and deactivation revoke the person's sessions.

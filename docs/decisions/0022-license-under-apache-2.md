# 0022 License under Apache-2.0

Status: Accepted, 2026-12-01.

## Context

The project is published as open source so that anyone can run a school on
their own server and contribute back.

## Decision

License the code under the Apache License 2.0, with a NOTICE file naming
"TrickTicAI and contributors". Every workspace `package.json` declares
`Apache-2.0`. Production dependencies must use licences compatible with
Apache-2.0 distribution; `node scripts/ci/licenses.mjs` checks them against an
allowlist with reviewed exceptions.

## Consequences

- Anyone may use, change and sell the software, with the patent grant and
  notice terms of Apache-2.0.
- Contributions are accepted under the same licence; no separate contributor
  agreement or sign-off is required.

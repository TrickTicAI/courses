# 0024 Validate every pull request in CI

Status: Accepted, 2026-12-01. Supersedes [0012](0012-use-local-validation-and-pr-handoff.md) and [0013](0013-validate-course-pull-requests.md).

## Context

A result must be reproducible by anyone, and it must be clear which commit
passed.

## Decision

Every pull request to `main` receives a validation result. The full gate runs the following checks through `scripts/ci/check.sh` in GitHub Actions: a
frozen install, registry generation, lint, typecheck, unit tests, the design
token check, the design system gallery tests, migration drift, and then the
production image in an isolated Docker Compose project with integration tests,
a worker smoke test, a schema comparison and the browser journeys in both
languages. Public pull requests also get dependency review, CodeQL and a
secret scan. The private workflow schedules workspace and production-stack checks in parallel. PRs confined to the review-only Markdown paths listed in [Testing and quality](../architecture/10-testing-and-quality.md) receive a whitespace check. The full gate runs on `main` after merge.

## Consequences

- Contributors can run the same script locally with Docker.
- A pull request records the commit that passed.

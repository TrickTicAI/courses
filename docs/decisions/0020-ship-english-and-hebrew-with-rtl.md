# 0020 Ship English and Hebrew with right-to-left layout

Status: Accepted, 2026-12-01. Supersedes [0009](0009-support-hebrew-and-english.md).

## Context

The product is built for schools that teach in Hebrew, English or both.
Right-to-left support is hard to add later.

## Decision

Every page lives under `/en` or `/he`. Hebrew renders right to left. Every
module ships `messages/en.json` and `messages/he.json` with identical keys,
checked by `pnpm generate`. Course content, quizzes, live sessions,
announcements and legal pages can be written in both languages and fall back
to the course's or school's main language. E-mails and certificate PDFs are
produced in both languages with the matching direction. The owner can offer one
or both languages; a turned-off language redirects to the main one.

## Consequences

- Screens use logical (start and end) layout and are checked in both
  directions.
- Adding a third language needs code changes in every module.

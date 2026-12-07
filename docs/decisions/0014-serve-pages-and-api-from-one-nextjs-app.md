# 0014 Serve pages and API from one Next.js application

Status: Accepted, 2026-12-01. Supersedes [0001](0001-use-typescript-monorepo.md) and [0002](0002-use-separate-api-service.md).

## Context

The prototype ran a separate API service next to the web app. Two servers
meant two deployments, cross-origin cookies and duplicated request types. A
self-hosted product should be one thing to run.

## Decision

One Next.js standalone server in `apps/web` serves both the pages and the
HTTP API. The API is a Hono application mounted at `/api` through a catch-all
route. Routes are declared with `@hono/zod-openapi`, which validates input,
publishes `/api/openapi.json` and gives the browser a typed client
(`platform/http/client.ts`). The repository is one pnpm workspace; features are
folders under `modules/`, not separate packages.

## Consequences

- Pages and API share one origin, one session cookie and one deployment.
- Server components call the same services as the API.
- The image runs three processes from the same build: the web server, a
  one-shot migration job and the job worker.

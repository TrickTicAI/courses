# 0017 Run background jobs with pg-boss

Status: Accepted, 2026-12-01.

## Context

E-mail, event reminders and checkout retries must not be lost when a request
fails halfway, and must not be sent for a change that was rolled back. A
separate queue service would add another thing for a school to run.

## Decision

Use pg-boss, which keeps its queue in the same PostgreSQL database. Code calls
`enqueue(tx, queue, payload)` inside the same transaction as the business
write. A separate worker process runs the module job handlers. Failed jobs
retry with backoff and then move to the `platform.dead` queue. The worker
records a heartbeat only after a job passes through its own queue.

## Consequences

- A job exists if and only if its business change committed.
- Handlers validate their payloads and must tolerate running twice.
- Health checks cover the worker separately from the web server.

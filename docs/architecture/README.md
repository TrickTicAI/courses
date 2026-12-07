# Platform architecture

One Next.js standalone server owns the web origin and Hono API. Each module supplies application logic. The web client uses the inferred HTTP types. Server-side sessions use the same Better Auth instance and database as the API.

| Process in the image | Readiness |
| --- | --- |
| `apps/web/server.js` | `/api/health/live` checks the process. `/api/health/ready` checks every migration name and SQL hash. Page and API requests receive 503 if the history differs. |
| `node dist/migrate.mjs` | Obtains an advisory lock, runs Drizzle's programmatic migrator and verifies history. Closing the physical connection releases the lock. |
| `node dist/worker.mjs` | Registers module handlers and records a heartbeat only after a job passes through its own queue consumer. |

PostgreSQL 18 is the default and CI target. Background jobs use pg-boss in the same database, so there is no other service to run.

## Identity and HTTP

Better Auth stores users, accounts, sessions, verification records and rate limits in PostgreSQL. New accounts receive the learner role. The platform guard checks sessions on every `/api/admin/*` request and admits admin and owner roles. Module-specific access rules belong in the service. The setup module provisions the first owner with the installer's one-time code.

The Node preload in the dev command and production image stamps the socket peer on incoming requests. By default it supplies the client address. When terminating TLS at a reverse proxy, store its exact address in `auth.trustedProxies` and configure the proxy to overwrite or append the client address. The server walks the forwarding chain from the trusted end. Use the provided server commands to preserve this boundary.

Hono validates inputs and publishes `/api/openapi.json`. The typed client is in `platform/http/client.ts`. API errors carry `error.code` and `error.requestId`. The response header and structured log contain the same ID. Better Auth retains its successful protocol responses and redirects. A webhook can use `rawWebhookBody` to read the exact signed bytes before JSON parsing.

## Data and configuration

Shared tables are exported by `platform/db/schema.ts`. The auth models are `user`, `session`, `account`, `verification` and `rateLimit`. Domain tables use UUIDs, indexed foreign keys, timezone-aware timestamps and database constraints. Enrolments are unique per user and course. Orders retain the purchase email, amount in minor units and currency. Their foreign keys restrict deletion of referenced users and courses.

Call `getSetting` and `setSetting` on the server. The registry validates writes and reads, with defaults for a new database. Secret settings use AES-256-GCM, a random nonce and the setting name as authenticated data. The key derives from `SECRET_KEY`, which also protects queued verification and reset links. Changing the bootstrap secret requires re-encrypting stored secrets and invalidates auth state.

Google activation follows `auth.google` (client ID and secret, or null). Each request reads the stored settings and selects a matching auth configuration. SMTP accepts a host, port, sender, optional credentials and either STARTTLS or implicit TLS. Sending with an empty provider returns `{status:'not_configured'}`. Reset and verification request endpoints report this state before promising delivery. Verification on sign-up is enabled when SMTP is configured.

Feature email jobs call `sendRenderedEmail({to, subject, text, html})` from `platform/email` with both localized bodies. The template controls the HTML language and direction. The transport uses the installation’s SMTP settings and returns `{status: 'sent'}` or `{status: 'not_configured'}`. Delivery errors propagate to the worker for retry.

## Side effects

Call `enqueue(tx, queue, payload)` inside the same Drizzle transaction as the write requiring the job. pg-boss uses that transaction's connection. The auth HTTP handler collects email hooks before committing its outer transaction. Failed enqueue rolls back the business write. Handlers validate payloads and must tolerate redelivery. Failures retry with backoff, then move to `platform.dead`. Inspect job state to diagnose exhausted retries. Worker health checks job processing independently of HTTP.

Follow the [module contract](modules.md) for ownership and discovery. The [testing guide](10-testing-and-quality.md) describes database and browser coverage.

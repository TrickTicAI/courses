# Check your school

Open **System health** in the admin sidebar. Owners and administrators can see the running version, the last worker heartbeat, database and migration status, the last mail delivery, disk space, backup results, job counts and recent problems. A worker that stops reporting for a minute needs attention. A disk with 10% or less space available needs more room. Email stays unconfigured until you save an SMTP server. Send a test message in Settings to check it.

A failed background job appears with its time and a **Retry** button. Correct the cause first. The button puts the existing job back in the queue. **Download support file** exports aggregate counts, service states, version, disk readings and the last successful backup time. It omits accounts, addresses, job bodies, request details, installation IDs, credentials and raw logs.

Run `./courses health` in the installation directory to see the same service readings and suggested actions. The command also checks whether the Compose containers and proxy are running and whether they logged an error. If the database is completely unreachable, it cannot authenticate a browser session. Use the terminal on that host.

## Updates and privacy

The worker checks GitHub's project release list at most once every 24 hours, including failed attempts. It stores the attempt time in PostgreSQL so restarts and multiple workers respect the same interval. The request carries no school identifier, account, installed version or usage count. GitHub receives the connecting IP address as part of the connection. **Turn off update checks** stops future checks. The worker contacts no monitoring service by default.

When a new version is visible, the system page shows the exact installer command. Run it in your installation directory during a maintenance window. An installation made with a hosting template updates through that hosting product by changing the pinned image. A private release list may be unreadable anonymously. In that case the screen reports the unavailable list and the worker tries again the next day. The app never receives a GitHub token.

## Connect your monitoring tools

- **Metrics.** Set `COURSES_METRICS_TOKEN` to a long random value before running the installer or rerunning `./courses install`. Give your scraper that value as a Bearer token and the path `/api/metrics`. The endpoint returns 404 to other requests. It reports service health, queued and failed jobs, disk usage and the last successful backup timestamp in Prometheus text format. An unavailable reading is omitted.
- **Logs.** `./courses logs` shows recent Compose logs. API request records contain a method, route, status and request identifier. Match `x-request-id` from a response to its JSON log entry.
- **Error reporting.** Set `COURSES_SENTRY_DSN` to an HTTPS project DSN for a Sentry-compatible receiver that you operate or choose. Rerun `./courses install` to apply it. API server errors send a fixed error description and request identifier. The envelope excludes headers, URLs, stack traces, credentials and user data. Set the variable to an empty value and rerun the installer to disconnect it.
- Hosting templates can set the same monitoring variables on the app container. Keep tokens in the product's secret store. Protect monitoring traffic with TLS.

[Encrypted off-site backups](offsite.md) · [Server sizing](sizing.md)

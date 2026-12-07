# Local recovery

Run `docker compose ps -a` in the installation directory. A successful migrate process exits with status 0. The app waits for migration and worker health. Inspect `docker compose logs migrate worker app` to identify the failing service.

If readiness reports a schema mismatch, run `docker compose run --rm migrate` with the intended image and database. A continuing mismatch means the database has different migration history. Restore the matching image or apply a forward migration. Preserve the volume and bootstrap secret while investigating.

Use a distinct Compose project and a free loopback port for local rebuilds. The local setup commands are in [CONTRIBUTING.md](../../CONTRIBUTING.md).

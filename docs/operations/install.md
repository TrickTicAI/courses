# Operate an installation

This page covers health checks, updates, backups, restore, moving servers and
troubleshooting for a school installed with the
[installer](../install/with-your-agent.md).

## Install and inspect

Install with the [install command](../install/with-your-agent.md) and a pinned release. Each installation is one Docker Compose project. The app, worker and migration job share an immutable image. PostgreSQL 18 stores accounts, configuration, courses and jobs in a named volume. Its port is internal. Long-running services restart after the Docker engine starts and retain three rotated log files of up to 10 MB each.

The default install directory is `$HOME/tricktic-courses`. In the examples below, change into your chosen install directory first. Keep its `config.json` private. It contains the database password, the persistent encryption key and the setup code. Anyone with Docker access can inspect container environments.

| Command | What it does |
| --- | --- |
| `./courses health` | Checks every service and the last five minutes of logs |
| `./courses logs` | Shows the last five minutes of service logs |
| `./courses backup` | Saves a database dump and the bootstrap configuration |
| `./courses restore /absolute/path/to/backup` | Restores a backup |
| `./courses update --version VERSION` | Backs up, then moves to another release |
| `./courses stop` | Stops the installation |

Run `./courses health`. This checks PostgreSQL, the worker's job-processing heartbeat, app readiness and the last five minutes of service logs. Run `./courses logs` locally to diagnose a failure. For a domain install also open the HTTPS URL from a browser to confirm DNS, reachability and certificate issuance.

## Update and roll back

Read the target release's notes on the [Releases page](https://github.com/TrickTicAI/courses/releases), especially database migrations and breaking changes. Allow a maintenance window. Run `./courses update --version VERSION`, replacing VERSION with the complete release number, such as a numbered release candidate. The command stops writers, backs up the database and keys, acquires and verifies the pre-built version, starts the migration job and checks the complete stack. It reports the backup directory before changing the release.

On failure, the updater attempts to restore the snapshot and prior version. After a host interruption, use the path in `update-backup` with `./courses restore /absolute/path/to/backup`. For a deliberate rollback, first stop new writes at the site, save a backup of the current data, then restore the pre-update backup. Writes made after that snapshot belong to the newer database. Keep both backups until you have checked the result.

## Video and file storage

Open **Settings → Video and file storage** as the owner. Local disk is the default. To use S3, supply a private bucket, endpoint, region and a key with bucket access and object read, write and delete permissions. Use HTTPS for remote storage. Verify the connection and select **Use for new files**. Each existing object keeps its recorded location.

From the installation directory, run `./courses move-storage s3` or `./courses move-storage local`. The command also migrates lesson files from older database-backed installations. It compares the SHA-256 of each source and the downloaded destination before committing the new location, then removes the old copy. Run the same command again after an interruption. Move files to local disk before changing the configured bucket or endpoint. Keep a backup until you have played a lesson and opened an attachment from the destination.

In the lesson editor, add a video block and select **Uploaded video**. Reselect the original file after an interruption. The worker converts one upload at a time, with up to two HLS renditions and a poster. It needs temporary disk for an upload and its outputs even with S3. Conversion uses CPU, and serving learners consumes bandwidth. A learner’s session and current access are checked when delivering private local content. Signed addresses expire in four minutes.

For hosted video, connect a provider in settings, verify the credentials and import a ready private video by its identifier. Bunny requires CDN token authentication and protected embeds. Mux requires signed playback IDs. Cloudflare requires signed URLs. Provider usage is billed by the owner’s provider. Upload WebVTT subtitles in the editor and use the course’s email watermark setting when desired. People who can watch can also record their screen.

### Runtime footprint

On Linux amd64, Docker reported 319,069,820 bytes for the base image at `1e09e8a` and 334,900,462 bytes for the protected-video build on that base. The increase was 15,830,642 bytes (15.1 MiB, 5.0%). FFmpeg, ffprobe and the x264 shared library accounted for 12,920,360 bytes. Both images used the same Node and Debian base. The normal installation still runs the app, worker and PostgreSQL, with a one-shot migration service.

A three-second 704 × 396 sample occupied 58,344 bytes before conversion and 945,459 bytes for the two HLS renditions, manifests and poster. Longer lessons, soundtracks and source compression change these numbers. Budget temporary space for the original plus the output during conversion. The worker removes successful upload sources.

## Back up and restore

Run `./courses backup` and copy the entire directory it prints to protected storage. The installer pauses the app and worker while it snapshots PostgreSQL and the media volume, then starts them again. The directory contains the database dump, the bootstrap configuration that opens encrypted settings, and a checksummed `media.tar` with local videos, captions, attachments, images, generated certificates and uploads in progress. The worker can regenerate temporary conversion output. Keep the whole directory private. The installer stores backups under `backups/` until the operator archives or removes them. Plan space for two database copies and two local media volumes during restore. Back up S3 objects separately using bucket versioning or a snapshot taken in the same maintenance window. Hosted providers retain their own video files.

Run `./courses restore /absolute/path/to/backup`. Courses verifies the local media archive, restores it into a fresh private volume, loads the dump into a separate database, then stops writers and switches the installation to the restored data. A health failure switches both the database and the media volume back. Older backups use their recorded release and its original storage layout. It uses the release and encryption key recorded with the backup, keeps the destination's address and database login, and checks health before removing the displaced database. A fresh host needs access to the backed-up version's release. Verify the owner account, a known course and the result of `./courses health`.

## Move to a server or change domain

1. Prepare Docker, Python and `curl` (or a signed-in GitHub CLI) at the destination. Back up the source and transfer the **whole backup directory** over an authenticated private channel.
2. Install the backed-up version into a new owner-only directory with the destination address. For a domain use `COURSES_DOMAIN` and a bind address reachable by the reverse proxy's certificate authority. Caddy serves HTTP on port 80 and HTTPS on port 443 and renews certificates. Its state lives in its own named volume.
3. Restore the transferred backup into the new install. Local files travel inside the backup. For S3, restore the matching objects and give the destination server private access to the configured endpoint and bucket. Open a paid lesson, play it through a segment change, and download a known attachment as an enrolled learner. Test health and inspect a known course before directing users to the destination. During final cutover, prevent new writes to the old site and take the final backup.
4. To change domain on the same machine, make the backup, run `./courses stop` in the old installation to release its ports, then install in a separate directory with the new domain and restore. The old volume remains available if the cutover fails. Run its original install command to start it again after stopping the new stack.
5. Update the site's external callback URLs with the providers you enabled. DNS, mail and payment account changes belong to the operator. Keep the old backup until verification is complete.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Release download fails | Check that the server reaches `github.com` and `api.github.com` over HTTPS (and, if the GitHub CLI is installed, that `gh auth status` succeeds) and that the version exists on the Releases page. |
| "GitHub's hourly limit for anonymous requests … is used up" | Install `git` and run the command again (the installer then reads the release tag without the API), wait up to an hour, or set `GITHUB_TOKEN` to any GitHub token. |
| Address already used | Choose a free port for private HTTP. On a domain server make ports 80 and 443 available to Caddy. |
| Setup rejects the code | Confirm the installation address and any locked owner email. An already claimed site uses ordinary sign-in. Rerunning the installer preserves the original setup code. |
| Worker or app unhealthy | Run the health and logs commands. Check the database, migration result, worker heartbeat and disk space. A recent error keeps the check red for the five-minute log window. |
| Restore or update interrupted | Keep the named volume and backup. Restore the backup printed before update. Rerun health after checking the logs. |

[TrickTicAI on YouTube](https://www.youtube.com/@TrickTicAI)

## Daily operation

Open [System health and monitoring](system.md) to diagnose the school from a browser. Set up [encrypted off-site backups](offsite.md) before putting real course data on the server. [Sizing](sizing.md) records the measured starting configuration. [Hosting templates](../install/hosting.md) cover managed container hosts and Kubernetes.

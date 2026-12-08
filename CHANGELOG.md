# Changelog

Notable changes to TrickTic Courses, newest first. Each release's notes on GitHub
also list every commit and new database migration (made by
`deploy/release/notes.py`); this file is the short, readable summary that the
project website shows on its changelog page.

Write new entries under **Unreleased** in the same pull request as the change.
When a release is cut, the heading becomes the version and date.

## Unreleased

## 0.1.2 (2026-12-08)

### Changed

- **Installing no longer depends on GitHub's API limit.** Each release now
  carries a `SHA256SUMS` file, so the install command checks the installer
  without an API request, and the installer reads the signed release tag
  with `git` when it is installed. Without `git`, it still uses the API
  (60 anonymous requests an hour per address; `GITHUB_TOKEN` raises it).
  The install command without a signed-in GitHub CLI needs release 0.1.2 or
  newer.
- **Plain error messages** instead of Python tracebacks when a download
  fails or the API limit is reached.
- **Install guide:** how to find the latest version number, the default
  address and port (`127.0.0.1:3000`), `GITHUB_TOKEN`, help for `--bundle`
  and `--fingerprint`, and a troubleshooting row for GitHub's limit.

## 0.1.1 (2026-12-08)

### Changed

- **Install without a GitHub account.** The installer and the install command
  in the README download the release over HTTPS when the GitHub CLI is not
  signed in, and check every file against the digests the signed release tag
  pins. With a signed-in GitHub CLI the installer also verifies the release's
  signed build record, as before. Set `GITHUB_TOKEN` if GitHub's hourly limit
  for anonymous requests is reached.

## 0.1.0 (2026-12-07)

The first public release.

### Added

- **Install and operate.** A pinned, checksum-verified installer that your AI
  agent runs on a Linux server with Docker, a one-time setup code, and a
  `./courses` command for health, updates with roll back, backups, restore and
  moving servers. Hosting templates for Coolify, Dokploy, CapRover, Portainer
  and Kubernetes.
- **Setup wizard and settings.** School name, logo and brand colour, languages
  and currency, sign-up modes, SMTP e-mail, payments, Google sign-in, and terms,
  privacy and accessibility pages.
- **Courses.** Sections and lessons with drafts and free previews, an
  autosaving lesson editor, uploaded video converted to HLS on your own disk or
  S3, YouTube, Vimeo and private hosted video, files to download, quizzes and
  PDF certificates with a public check page.
- **Learners.** A dashboard that resumes where the learner left off, progress,
  notifications, live sessions with calendar files and reminders, and
  announcements.
- **Selling.** Stripe Checkout with your own keys (one-off prices, bundles,
  memberships and instalments) and Grow for one-off ILS purchases, coupons,
  guest checkout, refunds, manual access, invoices and credit notes, tax,
  checkout reminders, affiliates and analytics.
- **Languages and themes.** English and Hebrew with right-to-left layout on
  every page, e-mail and certificate, and light and dark themes.

### Known limits

- Stripe and Grow have not yet been run by the maintainers against a live
  merchant account; Grow has not yet been tested against a live Grow account.
  Please report any payment problem.
- There is no mobile app; schools work in the browser.

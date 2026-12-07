# TrickTic Courses

Sell your courses from your own server, in English and Hebrew.

[![YouTube: TrickTicAI](https://img.shields.io/badge/YouTube-TrickTicAI-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://www.youtube.com/@TrickTicAI)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue?style=for-the-badge)](LICENSE)

> **Watch on YouTube.** See TrickTic Courses being built and used on the
> [TrickTicAI channel](https://www.youtube.com/@TrickTicAI).

TrickTic Courses is a free, open-source course platform that you run yourself.

- **Hebrew and English first.** Every page, e-mail, invoice and certificate
  works in Hebrew, laid out right to left, and in English. Course content and
  pages can be written in both. Six more interface languages, including Arabic,
  ship as community translations.
- **Paid into your own Grow or Stripe account.** Learners pay with Grow, the
  Israeli payment provider, or with Stripe, through your own merchant account,
  so the money goes straight to you. There is no platform fee.
- **Installed by your AI agent, configured in the browser.** Your coding agent
  runs one command on the server. You open the printed address, enter a
  one-time setup code and set up the rest in a wizard.

> **Early release.** Grow has not yet been tested against a live Grow account,
> and Stripe has been tested only with test keys. If you take real payments,
> please [report any problem](https://github.com/TrickTicAI/courses/issues).

## What it does

- **Courses and lessons.** Sections and lessons with drafts, free preview
  lessons and drag to reorder. An autosaving lesson editor with text, headings,
  lists, callouts, code, links, pictures, files to download and video. Lessons
  can open on a date, some days after enrolment, or after earlier lessons or a
  quiz.
- **Video.** YouTube and Vimeo links, or your own uploads: the school converts
  them into streaming versions and plays them only to enrolled learners through
  short-lived private links, with subtitles and an optional e-mail watermark.
  Bunny Stream, Mux and Cloudflare Stream can be connected instead, and files
  can live on the server's disk or in S3-compatible storage.
- **Quizzes, assignments and certificates.** Lesson and final quizzes with four
  question types, pass marks and attempt limits. Assignments with text, link or
  file answers and teacher feedback. A PDF certificate on completion, with a
  public verification page.
- **Community and teaching.** Lesson discussions with moderation, course
  reviews, learner groups, an instructor role with a roster and review queue,
  live sessions with calendar files and reminders (linking to your own meeting
  tool), announcements and in-app notifications.
- **Selling.** Prices per course in many currencies, free enrolment, coupons,
  bundles, monthly or yearly memberships and instalment plans (through Stripe),
  guest checkout, refunds, disputes, manual access with an end date, numbered
  PDF invoices and credit notes, tax settings, checkout reminders and an
  affiliate programme. Grow takes one-time payments in ILS.
- **Your own site.** A page builder for the home page and other pages (hero,
  text, picture, courses, quote, questions and call to action), header and
  footer links, school name, logo and colours, terms, privacy and accessibility
  pages per language, a sitemap and search-engine data, and light and dark
  themes.
- **People and sign-in.** E-mail and password, Google, one OpenID Connect
  provider of your choice, passkeys and two-factor codes. Owner, admin,
  instructor and learner roles, invitations that can include a course, sign-up
  open, by invitation or for buyers only, and an activity log.
- **E-mail.** Your own SMTP server for account and purchase e-mails, and
  broadcasts to everyone, one course, one group or a list, with scheduling and
  unsubscribe links.
- **Data and privacy.** Course export and import between schools, learner
  enrolment from CSV or Excel, order export to CSV, and personal-data requests:
  learners download their data or ask for deletion, and admins handle the queue.
- **Analytics.** Revenue, orders, enrolments, active learners, completion and
  lesson drop-off, filtered by group.
- **For your agents and tools.** Access tokens with scoped permissions, a
  documented HTTP API, an MCP server for AI agents, and signed webhooks.
  Optional AI writing and translation in the course editor with your own
  Anthropic, OpenAI or compatible key.
- **Running it.** A health page, one-command backup, restore and update with
  automatic rollback, encrypted off-site backups, and templates for Coolify,
  Dokploy, CapRover, Portainer and Kubernetes (Helm).

### Known limits

- Grow and Stripe have not been tested with live accounts yet (see above).
- Grow takes one-time purchases in ILS only. Memberships and instalments need
  Stripe.
- Refunds from the admin pages return the full amount.
- Invoices are PDF documents from the school. They are not submitted to a tax
  authority and have no Israeli allocation number.
- No built-in live video: live sessions link to Zoom, Meet or similar.
- No import from other course platforms, and no SCORM, LTI or SAML.
- Web only; there is no mobile app.

## Screenshots

| English | עברית (Hebrew) |
| --- | --- |
| ![The public home page in English](docs/images/screenshots/home-en.png) | ![The public home page in Hebrew, right to left](docs/images/screenshots/home-he.png) |
| Home page | Home page |
| ![A course page in English](docs/images/screenshots/course-en.png) | ![A course page in Hebrew](docs/images/screenshots/course-he.png) |
| Course page | Course page |
| ![A lesson in the lesson player](docs/images/screenshots/lesson-en.png) | ![A lesson in Hebrew](docs/images/screenshots/lesson-he.png) |
| Lesson player | Lesson player |
| ![The learner dashboard](docs/images/screenshots/learner-dashboard-en.png) | ![The learner dashboard in Hebrew](docs/images/screenshots/learner-dashboard-he.png) |
| Learner dashboard | Learner dashboard |
| ![The owner's course list](docs/images/screenshots/owner-courses-en.png) | ![The owner's course list in Hebrew](docs/images/screenshots/owner-courses-he.png) |
| Owner's course list | Owner's course list |
| ![The course editor](docs/images/screenshots/course-editor-en.png) | ![The course editor in Hebrew](docs/images/screenshots/course-editor-he.png) |
| Course editor | Course editor |
| ![Payment settings with Grow and Stripe](docs/images/screenshots/payments-en.png) | ![Payment settings in Hebrew](docs/images/screenshots/payments-he.png) |
| Payment settings | Payment settings |
| ![The payments step of the setup wizard](docs/images/screenshots/wizard-payments-en.png) | ![The payments step of the setup wizard in Hebrew](docs/images/screenshots/wizard-payments-he.png) |
| Setup wizard: payments | Setup wizard: payments |

The screenshots come from a real installation with sample data; refresh them
with `scripts/publish/screenshots.sh`.

## Install

You need a Linux server with Docker Engine, Docker Compose v2.24 or newer,
Python 3.9 or newer and `curl`; no GitHub account is needed. For HTTPS, point a domain
at the server and open ports 80 and 443. The
[install guide](docs/install/with-your-agent.md) lists every option.

Give that guide to your AI coding agent on the server, or run it yourself. Set
`COURSES_VERSION` to a release number from the
[Releases page](https://github.com/TrickTicAI/courses/releases)
(without the `v`), and `COURSES_DOMAIN` for HTTPS, then run:

```sh
( set -eu
  : "${COURSES_VERSION:?set COURSES_VERSION to the release number}"
  src=$(mktemp -d)
  trap 'rm -rf -- "$src"' EXIT
  if gh auth status >/dev/null 2>&1; then
    gh release download "v$COURSES_VERSION" --repo TrickTicAI/courses --pattern courses-installer.pyz --dir "$src"
    checksum=$(gh release view "v$COURSES_VERSION" --repo TrickTicAI/courses --json assets --jq '.assets[] | select(.name=="courses-installer.pyz") | .digest')
  else
    curl -fsSL --proto =https -o "$src/courses-installer.pyz" "https://github.com/TrickTicAI/courses/releases/download/v$COURSES_VERSION/courses-installer.pyz"
    checksum=$(curl -fsSL --proto =https "https://api.github.com/repos/TrickTicAI/courses/releases/tags/v$COURSES_VERSION" |
      python3 -c 'import json, sys; print(next(a["digest"] for a in json.load(sys.stdin)["assets"] if a["name"] == "courses-installer.pyz"))')
  fi
  ( cd "$src" && printf '%s  courses-installer.pyz\n' "${checksum#sha256:}" | sha256sum --check --status )
  python3 "$src/courses-installer.pyz" install --version "$COURSES_VERSION"
)
```

The installer prints a setup address and a one-time setup code. Open the
address, enter the code, and follow the [setup guide](docs/guide/setup.md).

## Documentation

- [Install with your agent](docs/install/with-your-agent.md)
- [Set up your school](docs/guide/setup.md)
- [Run your school](docs/guide/running-a-school.md)
- [Payments](docs/guide/payments.md)
- [E-mail](docs/guide/email.md)
- [Languages](docs/guide/languages.md)
- [Hosting templates](docs/install/hosting.md)
- [School API](docs/api/school.md) and [running your school with an AI agent](docs/agents/run-your-school.md)
- [Operations: updates, backups and restore](docs/operations/install.md)
- [Architecture](docs/architecture/README.md) and [decision records](docs/decisions/README.md)
- [All documentation](docs/README.md)

## Built with

Next.js 16, Hono, Better Auth, PostgreSQL 18 with Drizzle ORM, pg-boss,
Stripe, Grow, FFmpeg and a Tailwind-based design system, in one pnpm workspace. See
[CONTRIBUTING.md](CONTRIBUTING.md) to run it locally and send changes, and
[SECURITY.md](SECURITY.md) to report a vulnerability.

## Follow along

Follow the project and its new releases on the TrickTicAI YouTube channel.

[![YouTube: TrickTicAI](https://img.shields.io/badge/YouTube-TrickTicAI-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://www.youtube.com/@TrickTicAI)

## License

TrickTic Courses is licensed under the [Apache License 2.0](LICENSE).
Copyright 2026 TrickTicAI and contributors. See [NOTICE](NOTICE).

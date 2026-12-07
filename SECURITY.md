# Security policy

TrickTic Courses handles accounts, payments and learners' personal data, so we
treat security problems seriously and handle them privately.

## Reporting a vulnerability

Please **do not open a public issue, discussion or pull request** for a
security problem.

Report it privately through GitHub's private vulnerability reporting: open the
repository's **Security** tab and choose **Report a vulnerability**, or go
straight to
<https://github.com/TrickTicAI/courses/security/advisories/new>.

Please include:

- what an attacker could do, and what they need first (a learner account, an
  admin account, network access to the server, ...);
- the release version or commit you tested, and how it was installed (the
  installer, Docker Compose from the repository, or a development setup);
- steps or a small proof of concept that reproduce it;
- any logs or request IDs that help, with secrets removed.

Use invented data. Leave out real Stripe keys, SMTP passwords, setup codes,
session cookies and real learners' details.

## Supported versions

Security fixes are released for the latest release only. Update with
`./courses update --version <version>` as the
[operations guide](docs/operations/install.md) describes.

## What happens next

We aim to acknowledge a report within five working days, agree on a fix and a
disclosure date with you, and credit you in the advisory unless you prefer
otherwise.

## Scope

In scope: the web app and its API, the job worker, the database migrations,
the installer and its `courses` command, and the release packaging in this
repository.

Out of scope: vulnerabilities in third-party dependencies that are already
public (report those upstream; we will update), problems in Stripe, Google, a
mail provider or a video provider themselves, and findings that need an
attacker who already controls the server, the Docker host or the owner
account.

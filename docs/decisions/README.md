# Architecture decision records

Each record is a numbered Markdown file with a status: Accepted, Superseded or
Proposed. Records 0001 to 0013 describe the prototype that came before the
current platform; each is superseded by a current record. The
[platform architecture](../architecture/README.md) describes how the current
decisions fit together.

## Current

- [0014 Serve pages and API from one Next.js application](0014-serve-pages-and-api-from-one-nextjs-app.md)
- [0015 Use Better Auth for accounts and sessions](0015-use-better-auth-for-accounts-and-sessions.md)
- [0016 Use PostgreSQL 18 and Drizzle migrations](0016-use-postgresql-18-and-drizzle-migrations.md)
- [0017 Run background jobs with pg-boss](0017-run-background-jobs-with-pg-boss.md)
- [0018 Build features as modules](0018-build-features-as-modules.md)
- [0019 Sell with Stripe Checkout and the school's own keys](0019-sell-with-stripe-checkout-and-your-own-keys.md)
- [0020 Ship English and Hebrew with right-to-left layout](0020-ship-english-and-hebrew-with-rtl.md)
- [0021 Embed YouTube and Vimeo video](0021-embed-youtube-and-vimeo-video.md)
- [0022 License under Apache-2.0](0022-license-under-apache-2.md)
- [0023 Self-host with a pinned installer and a one-time setup code](0023-self-host-with-a-pinned-installer.md)
- [0024 Validate every pull request in CI](0024-validate-every-pull-request-in-ci.md)

## Superseded (prototype)

- [0001 Use a TypeScript monorepo](0001-use-typescript-monorepo.md)
- [0002 Use a separate API service](0002-use-separate-api-service.md)
- [0003 Use PostgreSQL and Drizzle](0003-use-postgresql-and-drizzle.md)
- [0004 Build an access-first MVP](0004-build-access-first-mvp.md)
- [0005 Use local credentials first](0005-use-local-credentials-first.md)
- [0006 Use API-owned cookie sessions](0006-use-secure-api-owned-cookie-sessions.md)
- [0007 Use normalized-e-mail entitlements](0007-use-normalized-email-entitlements.md)
- [0008 Use a video provider abstraction](0008-use-video-provider-abstraction.md)
- [0009 Support Hebrew and English](0009-support-hebrew-and-english.md)
- [0010 Defer payment provider integration](0010-defer-payment-provider-integration.md)
- [0011 Use Stripe Checkout for course purchases](0011-use-stripe-checkout-for-course-purchases.md)
- [0012 Use local validation as the merge gate](0012-use-local-validation-and-pr-handoff.md)
- [0013 Validate pull requests on GitHub](0013-validate-course-pull-requests.md)

# TrickTic Courses documentation

## Run a school

| Page | Covers |
| --- | --- |
| [Install with your agent](install/with-your-agent.md) | Requirements, options, the one-command install and the health check |
| [Set up your school](guide/setup.md) | The one-time setup code, the setup wizard, settings, sign-up modes, Google sign-in, legal pages and roles |
| [Run your school](guide/running-a-school.md) | Courses, lessons, quizzes, certificates, people, invitations, live sessions, announcements and analytics |
| [Payments](guide/payments.md) | Connecting Grow or Stripe with your own account, test mode, bundles, memberships, instalments, invoices, prices, coupons, orders, refunds and manual access |
| [E-mail](guide/email.md) | SMTP settings and every message the school sends |
| [Languages](guide/languages.md) | English and Hebrew, right-to-left layout, community translations, turning languages on and off, translating content |
| [Operations](operations/install.md) | Health, updates, backups, restore, moving servers and troubleshooting |

## Develop

| Page | Covers |
| --- | --- |
| [Contributing](../CONTRIBUTING.md) | Local setup, checks and pull requests |
| [Platform architecture](architecture/README.md) | Processes, identity, HTTP, data, settings and background jobs |
| [Module contract](architecture/modules.md) | How to add a feature module |
| [Testing and quality](architecture/10-testing-and-quality.md) | What CI checks and how to run focused tests |
| [Load time](performance/load-time.md) | Budgets, measurements and what was done to meet them |
| [Security review](security/review.md) | What was reviewed for the first release, fixed or recorded |
| [Design system](design/README.md) | `@platform/ui`, building screens, visual direction and assets |
| [Decision records](decisions/README.md) | Why the platform is built the way it is |
| [Local recovery](operations/local-dev-recovery.md) | Fixing a local Docker Compose stack |

Each module documents its HTTP API in `modules/<id>/API.md`, for example
[courses](../modules/courses/API.md) and [billing](../modules/billing/API.md).
The running app publishes the full OpenAPI document at `/api/openapi.json`.

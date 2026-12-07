# 0019 Sell with Stripe Checkout and the school's own keys

Status: Accepted, 2026-12-01. Supersedes [0007](0007-use-normalized-email-entitlements.md), [0010](0010-defer-payment-provider-integration.md) and [0011](0011-use-stripe-checkout-for-course-purchases.md).

Update: later releases added Grow, the Israeli payment provider, for one-time
purchases in ILS, and bundles, memberships and instalments through Stripe
Billing. See the [payments guide](../guide/payments.md).

## Context

Schools want to be paid directly, without a platform taking a share, and
without the software handling card data.

## Decision

Sell one-time course purchases through Stripe Checkout. The owner pastes the
school's own Stripe secret key and webhook signing secret into the admin
pages; they are stored encrypted. Access is granted only from signed webhook
events, at `/api/billing/webhook`, and duplicate events are ignored. Course
access is a set of grants per account and course, each with a source: an
order, an invitation or a manual grant. Refunds and disputes remove only the
grant of that order. Guests may buy with an e-mail address and then claim the
order with a new or existing account. Coupons, free enrolment, manual access,
orders with CSV export, full refunds and sales analytics are part of the same
feature.

## Consequences

- Payments go straight to the school's Stripe account; card data never
  reaches the server.
- Test-mode keys give a full test shop with Stripe test cards.
- Subscriptions and other payment providers are not part of the first
  release.

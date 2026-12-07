# Payments

Learners pay directly into the school's own Stripe or Grow account. The software takes no fee. Free enrolment works without a connected payment provider.

> **Not yet tested with live accounts.** Grow support has not yet been tested
> against a live Grow account; it was built against Grow's published API and
> tested with a local stand-in. Stripe has likewise not been tested with live
> keys by the maintainer. Try a small real payment and a refund before you
> open sales, and please
> [report any problem](https://github.com/TrickTicAI/courses/issues).

## Connect Stripe

You need a Stripe account. Only the owner can change the keys.

1. Open **Admin → Payments** (`/<locale>/admin/payments`). The page shows your
   **webhook address**. It is your site address followed by
   `/api/billing/webhook`, for example
   `https://courses.example.com/api/billing/webhook`.
2. In the Stripe Dashboard, open **Developers → Webhooks** and add an endpoint
   with that address. Select these events:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.async_payment_failed`
   - `checkout.session.expired`
   - `charge.refunded`
   - `charge.dispute.created`
   - `invoice.paid`, `invoice.payment_failed`, `invoice.marked_uncollectible`
   - `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`
3. Copy the endpoint's **signing secret** (it starts with `whsec_`).
4. Copy your **secret key** from **Developers → API keys**. It starts with
   `sk_test_` or `sk_live_`. A restricted key (`rk_test_` or `rk_live_`) also
   works.
5. Paste both into **Stripe keys** and select **Save keys**.
6. Select **Verify connection**. Stripe confirms that the key works and that
   its mode matches.

The keys are stored encrypted and are never shown again. **Disconnect
Stripe** stops paid courses from being bought at once; existing orders and
access stay as they are.

The webhook address must be reachable from the internet over HTTPS. A school
installed on a loopback address can take test payments only if you forward
webhooks to it yourself, for example with the Stripe CLI.

## Test mode

With `sk_test_` (or `rk_test_`) keys, the school runs in test mode. The admin
pages and the checkout show a test-mode notice, and Checkout accepts only
[Stripe test cards](https://docs.stripe.com/testing). Nothing is charged.

Test and live mode in Stripe have separate keys and separate webhook
endpoints. To go live, add the same webhook address in live mode, then replace
both keys with the live secret key and the live endpoint's signing secret.
Events from the other mode are rejected.

## Prices

**Admin → Prices** lists every course with its price and whether it can be
bought now. Enter the price in normal currency units (for example `49.90`) and
pick the currency. The site currency from **Settings → Languages and currency**
is the default.

- A price of `0` makes the course a **free enrolment**. Learners sign in and
  enrol with one click.
- A course without a price is free in the site currency.
- Paid courses become available when a payment provider is connected.
- Changing a price does not change existing orders.

Stripe decides which currencies and payment methods your account accepts.
The selling settings control tax for newly created checkouts.

## How buying works

On a course page, people without access see the price, a **Have a coupon?**
field and a **Buy now** button (or **Enrol for free**).

- **Signed-in learners** go to Stripe Checkout and come back to the order page
  (`/<locale>/checkout/<order-id>`). Access starts when Stripe confirms the
  payment through the webhook. An unpaid Checkout expires after one hour.
- **Guests** can buy with only an e-mail address when e-mail is configured and
  sign-up is not limited to invitations. After payment they receive a
  confirmation e-mail with a link to create their account, which gets the
  course. If an account with that address exists, its owner signs in and
  claims the order on the order page.
- Delayed payment methods stay pending until Stripe reports success or
  failure.
- A coupon that makes the price zero gives a signed-in learner access at once,
  without Stripe.

The buyer gets a payment receipt by e-mail when e-mail is configured.

## Coupons

**Admin → Coupons** lists coupons with their use and creates new ones. A
coupon has:

- a code of letters, digits, `_` or `-` (up to 40 characters; learners can
  type it in any case);
- a percentage (1 to 100) or a fixed amount in one currency;
- optionally one course (otherwise all courses);
- optionally a start and end time;
- optionally a maximum number of uses.

A coupon in use at an open Checkout is reserved until that Checkout is paid
or expires. Paid and refunded purchases count as used. The price never goes
below zero.

## Orders and refunds

**Admin → Orders** lists orders, newest first, with filters for course,
e-mail, coupon, status (pending, paid, cancelled, refunded, disputed) and
date. **Export** downloads the filtered orders as CSV.

The order page shows the amounts, the coupon and the full history of the
order. **Refund** returns the full amount through the original provider and removes the
access that the order gave. Some refunds stay pending until the provider confirms
them.

Refunds you make in the Stripe Dashboard, including partial refunds, and
disputes also remove that order's access when Stripe reports them. Access the
learner has from another source, such as a manual grant, stays.

## Manual access

**Admin → Course access** gives a learner a course without a purchase, or
takes it back.

- The learner needs an account. Enter their e-mail, pick the course and
  optionally a date when access ends.
- Revoking removes only access granted on this page. Access from a purchase
  stays until it is refunded.
- The learner is notified by e-mail when e-mail is configured.

To give a course to someone who has no account yet, send an
[invitation](running-a-school.md#invitations) with that course.

## Analytics

**Admin → Analytics** shows revenue per day and currency, counting each sale
on its payment day and subtracting known refunds and disputes. Amounts do not
include Stripe's fees or currency conversion. See
[Run your school](running-a-school.md#analytics).

## Bundles, memberships and instalments

In **Admin → Selling plans**, create an offer, give it a name, enter the price and currency, and choose its courses. Buyers find published offers under **Course offers**. A bundle has one price for all its courses. Refunding it removes only that purchase's access.

A membership charges the displayed amount every month or year through your Stripe account. Choose specific courses or include every published course, including courses published later. Members can update payment details in the Stripe customer portal and cancel from **My memberships and instalments**. Enable the customer portal in your Stripe Dashboard. Scheduled cancellation keeps access until the paid period ends. Configure Stripe Billing to cancel a subscription or mark it unpaid after the final retry so the school receives a definitive end state.

For instalments, enter the amount **per payment** and the number of monthly payments for one course. Stripe collects the payment method at Checkout. A finite subscription schedule collects the instalments and ends automatically. Access begins at the first successful payment and continues after the last scheduled instalment clears. A final failed retry removes access. On the order, an admin can keep access or restore the provider's decision. Both changes appear in the order history.

## Connect Grow for one-off purchases

Grow has not yet been tested against a live Grow account (see the note at the
top of this page). Start in sandbox mode, then make one small live purchase and
refund it before you open sales.

In **Admin → Payments → Grow**, enter the user ID and payment page code for your own Grow merchant account. Choose sandbox or live, save, then verify with your full name and Israeli mobile number. Verification creates an unopened payment page without making a charge. Your school encrypts the merchant credentials. The provider must be able to reach the school's HTTPS address. [Grow authentication](https://developers.grow.business/reference/authentication)

For one-off course and bundle prices in ILS, buyers can choose Grow and enter their full name and Israeli mobile number. The school supplies a signed notification address for each checkout, verifies Grow's current payment record server to server and acknowledges delivery after recording the result. Returning from a payment page alone grants no access. Memberships and instalments use Stripe Billing. [Grow payment process](https://developers.grow.business/reference/create-payment-process) · [Grow callback](https://developers.grow.business/reference/server-to-server-callback)

Refund from the order screen. Grow's published status codes cover paid, declined, voided and refunded transactions. When your bank or Grow notifies you of a dispute separately, open the paid order, enter the bank's case reference and select **Record dispute and revoke access**. The school checks the original Grow transaction, records the owner and reference, issues the credit note and reverses any commission. [Grow status codes](https://developers.grow.business/reference/parameter-mapping) · [Grow refunds](https://developers.grow.business/reference/refund-transaction)

## Tax, receipts and invoices

Under **Admin → Payments**, enter the registered seller name, address and tax registration number before taking payments. Choose whether listed prices include tax or add it at checkout. With the school rate, tax is calculated on the discounted price and rounded in the currency's smallest unit. Stripe Tax uses the buyer's billing address and your own Stripe account's tax registrations. Grow purchases using Stripe Tax also require a connected Stripe account.

The school stores net, tax and total per order. Paid orders receive numbered invoices. Refunds receive numbered credit notes referring to their invoice. Buyer and admin can use **Download documents** on their order page. Documents use the purchase language, preserve the seller and amount at issue, and share one installation-wide sequence. A transaction that rolls back leaves its number available. Historical orders predating this feature get their documents on first download using the available order and seller details. Check those details before generating historical documents.

This guide is not legal or tax advice. Country-specific official invoice schemes, fiscal authority submission and clearance are outside the scope of these PDFs.

## Checkout reminders and affiliates

Enable reminders under **Admin → Payments**. The checkout asks the buyer to enter their address and opt in. The school makes one send attempt two hours after checkout, subject to the order state, consent, unsubscribe and the owner switch. A returned buyer can open a fresh checkout from the reminder. **Admin → Analytics** shows recovered sales.

Enable affiliates in the same settings and choose the attribution window and commission percentage. A signed-in learner creates their personal link from **Affiliate programme**. The latest eligible link sets the referral for a purchase within the window. The initial checkout records the commission rate for the sale and its plan payments. Commission is calculated on the amount before tax and reduced proportionately on refund. An affiliate sees their sales, earnings, paid amount and balance. After paying an affiliate yourself, record the amount and payment reference under **Admin → Affiliates**. A later refund can leave a negative balance for the next payout.

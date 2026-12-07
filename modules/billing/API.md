# Billing API

## Screens

| Path under `/{locale}` | Who | What |
| --- | --- | --- |
| `/admin/payments` | Admin (keys: owner) | Stripe keys, test-mode notice, the webhook address and its events, verify and disconnect |
| `/admin/prices` | Admin | Every course's price and whether it can be bought now |
| `/admin/coupons` | Admin | Coupon list with usage and the new-coupon dialog |
| `/admin/orders`, `/admin/orders/{orderId}` | Admin | Filtered orders, CSV export, order detail with history and full refund |
| `/admin/access` | Admin | Manual grants with an optional end date, and revocation |
| `/admin/analytics` | Admin | Revenue, orders, enrolments, active learners, completion and lesson drop-off |
| `/checkout/{orderId}` | Buyer | The return page after Stripe or a free enrolment: live order state, claim for an existing account |

The course page renders `CoursePurchaseSlot({courseId,locale})` from the public billing index (a server component; the courses module shows it only to viewers without access). The admin pages wrap their screens in a frame placeholder until the accounts module's shared `AdminFrame` lands. Secrets and server-side services never reach client components.

## Client and wire types

Call the same origin with Better Auth cookies. The generated RPC client is `api(location.origin).api` from `platform/http/client`. For example, call `client.billing.checkout.$post({json:input})` and `client.admin.billing.courses[':courseId'].price.$put({param:{courseId},json:{amount:'49.90',currency:'ILS'}})`. The OpenAPI 3 document is at `GET /api/openapi.json`. JSON routes accept `Content-Type: application/json`. Table paths below are absolute. Omitted body, query or path parameters mean none.

- IDs for courses, orders and request keys are UUID strings. The request key must be unpredictable. Generate it with `crypto.randomUUID()`, keep it in session storage for that checkout, and reuse it on network retries. Changing the order input requires a new key.
- `locale` is `en | he`. An email is a valid address of at most 254 characters. Coupon codes match `[A-Za-z0-9_-]{1,40}` after trimming and are case-insensitive.
- `amount` is a major-unit decimal string with up to eight digits before the decimal, no redundant leading zeros, and at most three fractional digits. It must fit the selected currency's minor unit and the 99,999,999 minor-unit application limit. `currency` is an uppercase supported ISO currency code. Zero decimals apply to yen. Stripe account and payment-method support is checked by the provider.
- All `*Minor` fields are integers in the currency's minor unit. Format for the chosen locale with `Intl.NumberFormat(locale,{style:'currency',currency})`, dividing by ten to the formatter's currency fraction digits. Charge amounts and discounts are computed on the server.
- `status` is `pending | paid | cancelled | refunded | disputed`. `Checkout` is `{orderId,status,checkoutUrl:string|null}`. Redirect only when a URL is present. A provider rejection can return a cancelled order. A success redirect can still lead to a pending order.
- JSON errors have the form `{error:{code:string,requestId:string}}`. Every endpoint can return 400 `invalid_input`, 503 `schema_unavailable` or 500 `internal_error`. Admin routes additionally return 401 `unauthenticated` and 403 `forbidden`. Use the paired `billing.errors.<code>` translations. Role “admin” includes owner.

## Public and learner routes

| Method and path | Auth and input | Success and additional errors |
| --- | --- | --- |
| GET /api/billing/courses/{courseId}/offer | Public. Optional query `coupon:string`. Published courses only. | 200 `{courseId,title,originalMinor,discountMinor,amountMinor,currency,available:boolean,guestCheckout:boolean,testMode:boolean\|null}`. An unset price is free in the site currency. An unconnected provider disables paid offers. A free result requires sign-in. Guest checkout also requires SMTP and a registration policy allowing purchasers. This call does not reserve coupon capacity. 404 `course_not_found`, 409 `coupon_unavailable`. |
| POST /api/billing/checkout | Learner session or guest. JSON `{courseId,requestKey,locale,email?:string,coupon?:string}`. With a session, the account determines identity. A guest supplies email. | 200 `Checkout`. Pending Stripe Checkout expires after one hour. A 100% discount grants access immediately to a signed-in learner. 401 `identity_required / unauthenticated / sign_in_required`, 404 `course_not_found`, 409 `already_enrolled / coupon_unavailable / request_key_conflict / wrong_payment_mode`, 502 `provider_unavailable`, 503 `payments_not_configured / guest_email_unavailable / feature_unavailable / stripe_fixture_unavailable`. |
| POST /api/billing/enrol | Learner session. JSON `{courseId,requestKey,locale}`. | 200 `Checkout` with `paid`, null URL and a zero-value order. Same errors as checkout, plus 409 `course_not_free`. Use for a course with an original price of zero. |
| GET /api/billing/checkout/{orderId} | The owning session or header `x-checkout-key: <requestKey>` for a guest. | 200 `{orderId,status,claimable:boolean,course:{id,slug,title},amountMinor,currency}`. `claimable` means the paid order is not linked to an account yet. 404 `order_not_found` when missing or inaccessible. The response contains no purchaser information. Use on the return page and read again while pending. |
| POST /api/billing/checkout/{orderId}/claim | Signed-in user with a verified email matching the purchase. JSON `{locale}`. | 200 `{orderId,courseId}`. Links an unassigned paid order in the access-grant transaction. Repeating the request is safe. 401 `unauthenticated`, 403 `verify_email`, 404 `order_not_found`, 409 `order_not_paid`, 503 `feature_unavailable`. |
| POST /api/billing/webhook | Stripe signature in `stripe-signature`. Body is the original Stripe event JSON, up to 1 MiB, including `id,type,created,livemode,data.object`. | 200 `{received:true}` for recognized or ignored signed events. 400 `invalid_signature / wrong_payment_mode`, 404 `order_not_found`, 409 `payment_amount_mismatch / provider_reference_mismatch / wrong_payment_mode`, 413 `payload_too_large`, 502 `provider_unavailable`, 503 `payments_not_configured / feature_unavailable / stripe_fixture_unavailable`. Never call from the browser. |

Render the order state from the API after Stripe redirects to the return page with `?return=success` or `?return=cancel`. Cancellation of browser navigation does not change a payment. For `?claim=existing`, offer sign-in, verification or account recovery, then call the claim endpoint. For a new guest, the accounts module issues an order-bound registration link in the purchase-confirmation email. A known verified account can receive access by email immediately. A matching unverified account must prove mailbox control. Paid guest checkout does not start a login session.

## Administration

| Method and path | Role and input | Success and additional errors |
| --- | --- | --- |
| GET /api/admin/billing/connection | Admin. | 200 `Connection = {configured:boolean,testMode:boolean\|null,webhookUrl:string}`. Mode is null without keys. Credentials never appear in the response. |
| PUT /api/admin/billing/connection | Owner. JSON `{keys:{secretKey,webhookSecret}\|null}`. API key prefix `sk_test_`, `sk_live_`, `rk_test_` or `rk_live_`. Signing secret prefix `whsec_`. Suffixes use letters, digits or underscores, maximum 512 characters per key. Null disconnects. | 200 `Connection`. Saving config and checking connectivity are separate operations. |
| POST /api/admin/billing/connection/check | Admin. | 200 `{connected:boolean,testMode:boolean}` from a Stripe Balance read. Mode mismatch yields false. 502 `provider_unavailable`, 503 `payments_not_configured / stripe_fixture_unavailable`. |
| GET /api/admin/billing/courses | Admin. | 200 `{paymentsConnected:boolean,defaultCurrency,items:[{courseId,title,status,amountMinor,currency}]}` for every course, drafts included. An unset price is reported as zero in the site currency. |
| GET /api/admin/billing/access | Admin. | 200 `{items:[{courseId,title,userId,name,email,expiresAt:ISO\|null}]}`, the active manual grants. |
| GET /api/admin/billing/courses/{courseId}/price | Admin. Includes drafts. | 200 `{courseId,title,amountMinor,currency}`. 404 `course_not_found`. |
| PUT /api/admin/billing/courses/{courseId}/price | Admin. JSON `{amount,currency}`, as defined above. | 200 `{courseId,amountMinor,currency}`. 400 `invalid_amount`, 404 `course_not_found`. Costs of existing orders remain their purchase-time values. |
| POST /api/admin/billing/access/grant | Admin. JSON `{courseId,email,locale?,expiresAt?:ISO-instant\|null}`. Optional locale selects the notification language, default is the learner's saved language. Expiry must be in the future. | 200 `AccessChange = {changed:boolean,notification:'queued'\|'not_configured'\|'unchanged'}`. 400 `expiry_in_past`, 404 `course_not_found / learner_not_found`, 503 `feature_unavailable`. |
| POST /api/admin/billing/access/revoke | Admin. JSON `{courseId,email,locale?}`. | 200 `AccessChange`. Removes the manual source. Purchase access is tied to its order and removed by a refund or chargeback. 404 `course_not_found / learner_not_found`, 503 `feature_unavailable`. |
| POST /api/admin/billing/orders/{orderId}/refund | Admin. | 200 `{status:'refunded'\|'refund_pending'\|'disputed'}`. Full refund through the original payment intent. Repeat calls use a stable provider idempotency key. For pending refunds display a pending notice and refresh the detail after the webhook. 404 `order_not_found`, 409 `order_not_refundable / wrong_payment_mode`, 502 `refund_failed / provider_unavailable`, 503 `payments_not_configured / feature_unavailable / stripe_fixture_unavailable`. |

Register the returned webhook URL for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded` and `charge.dispute.created`. Metadata links the Checkout Session and PaymentIntent to the local order. Completion with unpaid status retains pending access. Reversals are terminal and remove only that order's grant. A partial refund also removes access, with the refunded amount recorded separately. These rules follow the provider's documented settlement and reversal events. [Stripe fulfillment](https://docs.stripe.com/checkout/fulfillment) · [Stripe refunds](https://docs.stripe.com/refunds)

## Settings, jobs and mail

The platform encrypts `payments.stripe` and `email.smtp`. Billing also reads `site.currency` and the settings module's `settings.signupMode`. `billing.checkout` retries session creation using the immutable order. `billing.email` receives a delivery UUID and reads its encrypted payload. The business transaction creates the job together with the change. A duplicate webhook creates no additional receipt, confirmation or grant. SMTP delivery uses the shared transport. A crash between SMTP acceptance and committing the delivery marker has the standard SMTP redelivery window.

The courses module sends the first access activation notice. Billing sends a separate grant notice when manual access changes for an already-enrolled learner, and a removal notice on manual revocation.

Templates are `receipt` (paid amount, currency and order), `confirmation` (order and a claim link when needed), `granted` (manual access and optional expiry), and `revoked` (manual removal). Every template has English and Hebrew plain text and HTML. Hebrew HTML has `lang="he" dir="rtl"`. For a free or fully discounted order the learner receives the confirmation. The access API reports `queued` only when SMTP is configured.

## Stripe double for Stage B

Use `modules/billing/tests/stripe-fixture.ts` from the test runner. The fixture uses the official Stripe SDK's webhook signing helper. It runs outside the application and opens an ephemeral HTTP port. It creates no external session or charge.

1. Call `const stripe = await startStripeFixture()` before starting the task app and worker. Pass `COURSES_TEST_STRIPE_ORIGIN=stripe.origin` to both processes. For containers, bind the fixture to `0.0.0.0` on the isolated test network, give it the DNS alias `stripe-fixture`, and use `http://stripe-fixture:<allocated-port>` as the origin. Let the fixture and browser-test driver share the same process so they share the session map and signing secret.
2. Configure the isolated application through its owner API using `{keys:fixtureKeys}` imported by the same test runner. Only the exact dummy key `sk_test_courses_fixture` enables the local HTTP transport. `fixtureKeys.webhookSecret` is generated for each test process. A check returns `connected:true,testMode:true`.
3. In each locale, use the Stage B UI to set a price, create a coupon, sign in and checkout. Intercept `https://checkout.stripe.test/**` in Playwright. Retrieve the matching record from `stripe.sessions.get(orderId)`. Check its `amount` and `currency` against the course price and coupon.
4. Build `const {payload,signature}=signedEvent(record,'checkout.session.completed')`. POST the exact `payload` string to `/api/billing/webhook` with JSON content type and the `stripe-signature` header. Redirect the intercepted page to `record.successUrl`. Verify access through the learner screen, refund through the admin screen, and verify removal in the learner session. Never set an order's status or grant access directly in this journey.
5. Close the fixture in teardown with `await stripe.close()`. The integration suite also exercises delayed settlement using an unpaid completion and a later async success.

## Parallel module integration

`server/peers.ts` loads only the public courses and accounts indexes. Missing peers fail the dependent operation. The test harness selects the real accounts and courses modules when present; its test-only substitutes use a separate table for transactional access and never write the enrolment spine.

## Selling offers and settlement

`POST /api/admin/billing/offers` creates an offer with `title`, `kind` (bundle, membership or instalment), `amount` in major units, `currency` and `courseIds`. A membership uses `interval` (month or year) and can select `allCourses`. An instalment offer selects one course and `instalments` between 2 and 60. Its amount is one payment. The storefront at `/{locale}/offers` displays the included courses and terms. Checkout accepts `offerId` alongside the first listed course ID. It snapshots the offer and uses the existing signed settlement and reversal paths. Recurring offers require a signed-in account.

One-off checkout accepts `provider` (stripe or grow). The public offer lists supported providers for the currency. Grow accepts ILS and requires `growContact: {fullName,phone}` with an Israeli mobile number. Grow with Stripe Tax also requires a billing address. Save encrypted `{keys:{userId,pageCode,sandbox}}` at `PUT /api/admin/billing/grow`; send null keys to disconnect. `POST /api/admin/billing/grow/check` takes the verification contact and creates an unopened payment process. The per-order callback verifies its signed URL, matches the authenticated Grow process and acknowledges committed payments. Owners can record a bank dispute with its reference at `POST /api/admin/billing/orders/{orderId}/grow-dispute`.

`POST /api/billing/plans/{orderId}/manage` requires the owning member session. Send `{locale,cancel:false}` for the Stripe portal URL or `{locale,cancel:true}` to cancel at period end. Each paid invoice creates one financial order. Retries preserve access until a final provider state. An administrator can set `keepAccess` through `POST /api/admin/billing/orders/{orderId}/override` for instalments. Read the order history for the access decision.

`PUT /api/admin/billing/selling` is owner-only. Its typed body covers seller details, tax mode, price tax treatment, manual rate, checkout reminders, affiliate attribution days and commission. Rates use basis points. An order's authorized reader can list documents at `GET /api/billing/orders/{orderId}/documents` and download a PDF by appending its number. Buyer access requires their session or the guest checkout key header. Administrative sessions can download documents for any order.

Checkout accepts `recoveryConsent` with the address the buyer entered. A reminder carries a recovery link and a localized unsubscribe page. `POST /api/billing/recovery/{token}/unsubscribe` suppresses further reminders to the address. A returning buyer must still complete payment. The recovery token grants no access to payment or account data.

Signed-in learners join via `POST /api/billing/affiliates` and see only their own results under `/{locale}/affiliates`. Personal links point to `GET /api/billing/referral/{code}?locale=en|he`. Owner payout recording uses `POST /api/admin/billing/payouts` with `affiliateId,currency,amount,reference`. A repeated matching reference returns the original payout.

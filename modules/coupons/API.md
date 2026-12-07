# Coupons API

All paths below require a Better Auth owner or admin session. The typed client uses `api(origin).api.admin.coupons.$get` and `.$post`. OpenAPI is served at `/api/openapi.json`. A JSON failure is `{error:{code:string,requestId:string}}`. Both routes can return 400 `invalid_input`, 401 `unauthenticated`, 403 `forbidden`, 503 `schema_unavailable` or 500 `internal_error`. Error translations are under `billing.errors`.

| Method and path | Input | Success and specific errors |
| --- | --- | --- |
| POST /api/admin/coupons | JSON `{code,courseId?,startsAt?,endsAt?,maxUses?,kind:'percent',percent}` or the same restrictions with `{kind:'fixed',amount,currency}`. | 201 `{code:string}` normalized to uppercase. 400 `invalid_amount / invalid_period`, 404 `course_not_found`, 409 `coupon_exists`. |
| GET /api/admin/coupons | Optional integer query `limit` (1–100, default 50) and `offset` (nonnegative, default 0). | 200 `{items:Coupon[]}`, ordered by code descending. A page shorter than the limit ends the list. |

`code` is 1–40 letters, digits, underscores or hyphens after trimming. `courseId` is an optional UUID. Omission applies the coupon to all courses. `startsAt` is inclusive, `endsAt` is exclusive. Both accept ISO timestamps with an offset and the end must be later than the start. `maxUses` is a positive 32-bit integer. `percent` is an integer from 1 to 100. Fixed `amount` is a positive decimal string in normal currency units and must match the checkout currency. See the [amount contract](../billing/API.md).

`Coupon` contains `code:string, courseId:UUID|null, kind:'percent'|'fixed', value:int, currency:string|null, startsAt:ISO|null, endsAt:ISO|null, maxUses:int|null, used:int, reserved:int`. For percent, value is the percent. For fixed, value is the minor-unit amount. Display usage and open reservations separately. Both occupy capacity. A paid or reversed purchase counts as used. Expiry or failure releases a reservation. The order amount cannot fall below zero.

For the learner's preview, pass `coupon` to the public billing offer route. Pass the same code to checkout for a locked recheck of scope, dates, currency and remaining uses. Coupon availability can change between preview and purchase. This module has no independent settings, jobs or emails. The Stripe browser double and purchase flow are in the [billing contract](../billing/API.md).

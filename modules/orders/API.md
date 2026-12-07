# Orders API

All routes require a Better Auth admin or owner session. Use `api(origin).api.admin.orders` and `/api/openapi.json`. Parameters below are the complete inputs. JSON failures are `{error:{code:string,requestId:string}}`. Common errors are 400 `invalid_input`, 401 `unauthenticated`, 403 `forbidden`, 503 `schema_unavailable` and 500 `internal_error`.

| Method and path | Input | Success and specific errors |
| --- | --- | --- |
| GET /api/admin/orders | Query filters below plus `limit` integer 1–100 (default 50), `offset` integer ≥0 (default 0). | 200 `{items:Order[],hasMore:boolean}`, newest first with order ID as a stable tiebreaker. 400 `invalid_period`. |
| GET /api/admin/orders/{orderId} | UUID path parameter. | 200 `Order & {events:Event[]}`. 404 `order_not_found`. |
| GET /api/admin/orders/export | Same filters. Exports all matching rows in batches. | 200 UTF-8 `text/csv`, attachment `orders.csv`. 400 `invalid_period`. Use the client's `.export.$get({query})` and its Blob or navigate to the same-origin export URL. |

All filters are optional. `courseId` is a UUID. `email` is a 1–254 character case-insensitive literal substring. `coupon` is an exact case-insensitive code up to 40 characters. `status` is `pending | paid | cancelled | refunded | disputed`. `from` and `to` are ISO instants with offsets and filter order creation time in the half-open interval [from,to). Each bound can be used independently. When both are present, from must precede to.

`Order` contains `id:UUID,courseId:UUID,title:string,userId:string|null,email:string,amountMinor:int,originalMinor:int,reversedMinor:int,currency:string,coupon:string|null,status,createdAt:ISO`. A null user ID identifies an unclaimed guest order. `Event` is `{id:string,kind:string,status:string,at:ISO}`, sorted by event time then ID. Kind is a machine code such as `checkout.created`, `enrolment.free`, `admin.refund`, `purchase.claimed`, or the signed Stripe event type. Legacy spine-only orders expose their stored values with an empty history.

CSV columns in order are `id,email,course,course_id,amount_minor,currency,coupon,status,created_at`. Fields use standard quoting and CRLF. Spreadsheet formula prefixes in text get a protective apostrophe. Use the billing endpoint `POST /api/admin/billing/orders/{orderId}/refund` for a full refund.

This module introduces no settings, jobs or emails. Receipt and confirmation templates, Stripe test doubles and currency formatting are described in the [billing API](../billing/API.md).

Selling offers add `kind` (course, bundle, membership or instalment), `netMinor`, `taxMinor` and the instalment access override state. The CSV appends `kind,net_minor,tax_minor` after the original columns. Amount remains the total including tax. A course filter includes orders containing the course through a bundle or plan. Each paid recurring invoice appears separately. The detail page includes the bilingual invoice and credit-note downloads and instalment override history.

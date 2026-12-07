# Analytics API

`GET /api/admin/analytics/overview` requires a Better Auth admin or owner session. Call `api(origin).api.admin.analytics.overview.$get({query})`. The OpenAPI document is at `/api/openapi.json`.

The optional query fields are `courseId:UUID`, `from:ISO instant` and `to:ISO instant`. Pass explicit offsets. The upper bound defaults to now. The lower bound defaults to 30 days before that upper bound. Results use [from,to) and UTC revenue days. A valid course ID without observations has empty or zero measures. There is no request body.

A 200 response has the following fields.

| Field | Type and meaning |
| --- | --- |
| from, to | Effective ISO timestamp strings. |
| orders | Integer count of orders created in the period under the course filter, including free, pending and reversed orders. |
| revenue | Array of `{day:'YYYY-MM-DD',currency:string,amountMinor:int}`, sorted by day then currency. Retained sales after known refunds or chargebacks, attributed to the original payment day. Existing spine-only orders use their creation date. Each currency is a separate series. Missing days can be displayed as zero. Amounts exclude provider fees and settlement conversions. |
| enrolments | Integer count of first grants per learner and course during the period. |
| activeLearners | Distinct learners with progress or quiz activity during the period. |
| completions | Number of certificates issued during the period. |
| courses | Array of `{courseId:UUID,title:string,enrolments:int,activeLearners:int,completions:int,cohortCompleted:int,completionRate:number|null}`. The rate is the fraction of learners first enrolled in the period who completed before its end. Null means no enrolments. |
| lessons | Array of `{courseId:UUID,lessonId:UUID,title:string,sectionPosition:int,lessonPosition:int,reached:int,completed:int,cohortCompleted:int,dropOff:int,dropOffRate:number|null}` in curriculum order within each course. Reached and completed count first reaches and first completions in the window. Cohort completed counts completions by the end among those first reached within the window. Drop-off is reached minus cohort completed. Rate is drop-off divided by reached, null for an empty cohort. |

Format fractions with `Intl.NumberFormat(locale,{style:'percent'})`. Format the revenue minor units in the corresponding currency, independently for each series. Keep null rates distinct from measured zero rates.

Errors have the shape `{error:{code:string,requestId:string}}`. Status codes are 400 `invalid_input / invalid_period`, 401 `unauthenticated`, 403 `forbidden`, 503 `schema_unavailable / feature_unavailable`, and 500 `internal_error`. The module uses grouped SQL for sales and one filtered aggregate call into the courses module for learning. It has no settings, independent jobs or email templates. The [billing contract](../billing/API.md) describes the Stripe double for generating test sales.

The overview also returns `selling.sales` and `selling.subscriptions`, grouped by currency. Sales rows include net, tax and total after recorded reversals, counts of bundles, recurring payments, affiliate sales and recovered checkouts in the reporting period. Subscription rows show active member count and net monthly recurring revenue at the period end, plus memberships ended during the period. Annual prices are divided by twelve. Foreign currencies are kept separate.

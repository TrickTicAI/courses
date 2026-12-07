# School API and outgoing webhooks

The school serves its browsable reference at `/en/api-reference` and `/he/api-reference`. Download the versioned OpenAPI description at `/api/v1/openapi.json`. Each operation declares its input and token permission. The browser API has its own description at `/api/openapi.json`.

## Call an operation

Set `SCHOOL_URL` to the school's origin. Supply the one-time token from Developer tools through the environment variable `COURSES_TOKEN`.

```sh
curl --fail-with-body "$SCHOOL_URL/api/v1/list_courses" \
  -H "Authorization: Bearer $COURSES_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"locale":"en"}'
```

| Permission | Operations |
| --- | --- |
| Read | List and read courses, their prices and quizzes, read orders and analytics |
| Content | Create and edit draft courses, sections, lessons and quizzes, set or remove a course cover, publish and delete courses |
| People | Grant and remove manual enrolments, list invitations, invite learners and revoke invitations |
| Selling | Set course prices, create coupons and refund orders |
| Settings | Change the school display name with an owner token |

Permissions are independent. Include Read when an editor needs to retrieve existing revisions. Management of tokens, delivery logs, provider keys and school configuration requires a browser session. Each token has its own 120-request minute window and authentication has an additional 240-request minute window per client address. A 429 response means the window is full. A 401 response means the token is missing, expired, revoked or invalid. A 403 response means the operation is outside the granted permissions. Error responses include a request ID.

## Set a cover picture and a price

`set_course_cover` uploads a picture and makes it the course cover in one call. Send the course ID, its current revision and an `image` with a file name, a `mimeType` of `image/jpeg`, `image/png` or `image/webp`, and the file bytes in base64 as `data`. The file may be at most 4 MiB and must really be of the stated type; the course editor applies the same rules. Pass `"image": null` to remove the cover. The operation works on draft and published courses and returns the next revision and the cover ID. A published course's cover is public.

```sh
jq -n --arg id "$COURSE_ID" --argjson rev "$REVISION" --rawfile data <(base64 -w0 cover.jpg) \
  '{courseId:$id, revision:$rev, image:{name:"cover.jpg", mimeType:"image/jpeg", data:$data}}' |
curl --fail-with-body "$SCHOOL_URL/api/v1/set_course_cover" \
  -H "Authorization: Bearer $COURSES_TOKEN" \
  -H 'Content-Type: application/json' -d @-
```

`set_course_price` sets the price as a decimal string in major units, such as `"49.90"`, with an ISO 4217 currency code such as `"ILS"`. The amount may have no more decimal places than the currency allows. An amount of `"0"` makes the course free. Without a currency, the course keeps its current currency, or takes the school currency if it has no price yet. `read_course` returns the stored price as `amountMinor` and `currency`.

```sh
curl --fail-with-body "$SCHOOL_URL/api/v1/set_course_price" \
  -H "Authorization: Bearer $COURSES_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"courseId":"'"$COURSE_ID"'","amount":"49.90","currency":"ILS"}'
```

A 404 response with `not_found` or `course_not_found` means the course does not exist. A 400 response with `invalid_file` means the picture bytes do not match `mimeType`, and `invalid_amount` means the amount does not fit the currency. A 413 response means the picture is larger than 4 MiB.

## Receive events

In **Developer tools → Webhooks**, register an HTTPS receiver and select the events. Copy the signing secret into the receiver's secret store. Events include `order.paid`, `order.refunded`, `enrolment.granted`, `enrolment.removed`, `course.completed` and `user.registered`. The service queues deliveries in the transaction that changes the school record.

A POST body includes an event ID, type, creation time and the affected record identifiers. Each attempt supplies a Unix timestamp in `X-Courses-Timestamp`, an HMAC in `X-Courses-Signature` and a delivery ID in `X-Courses-Delivery`. Use the unmodified body bytes for verification.

```python
import hashlib
import hmac
import json
import os
import time

def verified_event(headers, raw_body):
    timestamp = headers["X-Courses-Timestamp"]
    if abs(time.time() - int(timestamp)) > 300:
        raise ValueError("Expired signature")
    key = os.environ["COURSES_WEBHOOK_SECRET"].encode()
    signed = timestamp.encode("ascii") + b"." + raw_body
    expected = "v1=" + hmac.new(key, signed, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, headers["X-Courses-Signature"]):
        raise ValueError("Invalid signature")
    return json.loads(raw_body)
```

Persist the event ID with the receiver's business change so duplicate attempts can return success safely. Respond with a 2xx status after accepting the event. The worker makes up to four retries with exponential back-off. The delivery log shows HTTP status and the first 1,024 response bytes. **Resend** creates a new delivery with the original event ID and a fresh signature. **Disable** stops future deliveries and skips pending attempts.

An operator running a trusted HTTP receiver on a private network can set `COURSES_WEBHOOK_HTTP_ORIGIN` on the app and worker to that one origin. HTTPS is the default. Receiver addresses must be free of embedded credentials. Redirects are rejected.

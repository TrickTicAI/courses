# Load time

Measured on 2026-12-01 on the production image, installed by the installer and populated by the
end-to-end journey (`tests/e2e/load-time.spec.ts`). The same test runs in Validate on every pull
request, in English and Hebrew, and fails when a page misses its budget
([`tests/e2e/budgets.json`](../../tests/e2e/budgets.json)).

## How it is measured

| Measure | Method | Budget |
| --- | --- | --- |
| Server response | Time to the first byte of the page, median of 7 warm requests, with the person's cookies | Public pages 200 ms, signed-in pages 600 ms |
| Largest contentful paint | A phone profile: 390 × 844, slow 4G (150 ms latency, 1.6 Mbit/s down), a 4× slower CPU, no cache; median of 3 | 2.5 s; 2.0 s for the course page and an owner-built page, which lead with an uploaded picture |
| Interaction delay | The same phone profile; a typical action on the page once it is ready (search, coupon field, sign-in field, new-course window, a key press in the player); the longest interaction, as INP counts it; median of 3 | 200 ms |
| First-load script | Compressed bytes of the JavaScript the page's HTML and hydration payload name; code loaded later on demand is not counted | 150 KB target; ceilings below |
| Data rounds | Rounds of API requests the browser makes after the page arrives, where one round waits on another | 1 |

## Results

Production image, both languages, after the fixes below. Times in milliseconds, script in KB.

| Page | Who | Response en / he | LCP en / he | Interaction en / he | Script | Data rounds |
| --- | --- | --- | --- | --- | --- | --- |
| `/` home | visitor | 13 / 15 | 772 / 776 | – | 233 | 1 |
| `/courses` catalogue | visitor | 14 / 11 | 632 / 688 | 48 / 56 | 240 | 1 |
| `/courses/[slug]` course page | visitor | 13 / 12 | 648 / 620 | 128 / 176 | 293 | 1 |
| `/sign-in` | visitor | 30 / 38 | 592 / 648 | 48 / 64 | 245 | 0 |
| `/dashboard` | learner | 38 / 44 | 732 / 720 | – | 237 | 0 |
| `/my-courses` | learner | 29 / 42 | 956 / 976 | – | 237 | 0 |
| `/learn/[lessonId]` lesson player | learner | 39 / 44 | 500 / 512 | 16 / 16 | 262 | 1 |
| `/certificates` | learner | 19 / 21 | 556 / 556 | – | 237 | 0 |
| `/admin/courses` | owner | 19 / 24 | 540 / 552 | 144 / 184 | 288 | 0 |
| `/admin/courses/[id]` course editor | owner | 35 / 35 | 536 / 536 | – | 320 | 0 |
| `/admin/orders` | owner | 23 / 21 | 540 / 552 | – | 283 | 0 |

The public pages make one round of browser requests: the header asks who is signed in, so the
pages themselves stay the same for everyone and cacheable. The lesson player records the visit.

## Fixes applied

- **The catalogue paints its courses from the server.** The search box reads the address in the
  browser, which made the whole list wait for JavaScript; the server now sends the first courses,
  so their pictures load at once. Largest contentful paint on a phone fell from 2.7 s to 0.6 s.
- **The first course pictures load first** (`fetchpriority="high"`).
- **Uploaded pictures come in one request, at the size shown.** A published course's cover and a
  picture on a published page are public: they are served directly (no redirect to a session-bound
  address) and may be cached for an hour. Every uploaded picture is also available as WebP at
  320, 640, 960, 1280 and 1920 pixels wide (made on first request and stored); covers and page
  pictures list them in `srcset` with the shown width in `sizes`, so a phone fetches one that fits.
  Lesson pictures and unpublished covers keep the viewer check and the ticket. The load-time
  suite fails if those pages fetch a picture through a redirect or at full size.
- **Design-system components are imported one by one** (`optimizePackageImports`). Through the
  `@platform/ui` barrel every page shipped every client component: about 35 KB less on every page.
- **The account menu and the legal-page editor load on demand.** Signed-out visitors never load the
  menu's popup code; only the legal-pages tab of the settings loads the rich-text editor.

Home page first-load script: 288 KB before, 233 KB after.

## Explained misses

**First-load script (target 150 KB).** Next.js 16 with React 19 alone takes about 130 KB
compressed (`react-dom` 63 KB, the App Router runtime about 65 KB). The rest of each page is the
design system's accessible popup machinery (Base UI and Floating UI for menus, dialogs, tooltips
and toasts), message formatting for two languages and the page's own components. Reaching 150 KB
would mean dropping client components from the shared frame, which the accessibility and
right-to-left behaviour rely on. Instead each audience has a ceiling just above today's size, so
any growth fails Validate: visitors 300 KB, learners 270 KB, the owner's pages 340 KB. The owner's ceiling rose from 330 KB
in December 2026, when the redesigned page builder gained its live preview (332 KB measured); the
preview and the course editor's Details tab load only when shown. The admin
analytics page (recharts, about 410 KB) is not in the measured set; it is loaded only by staff.

Every other budget is met on every measured page in both languages.

## Run it yourself

```sh
tests/e2e/run.sh                      # build the image, install two schools, run every suite
E2E_LOCALES=en E2E_ARGS='--project journey --project load-time' tests/e2e/run.sh
```

Results are written to `test-results/e2e/<locale>/load-time-<locale>.json`.

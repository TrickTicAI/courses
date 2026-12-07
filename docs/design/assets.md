# Design assets and their origin

Every picture, font and icon set the design system ships, where it came from
and under what licence. Add a row here whenever an asset is added.

## 3D clay pictures (`platform/ui/src/art`)

Generated on 2026-12-01 for the design system with OpenAI's image model
`gpt-image-2.6-sunburst` (1024 × 1024, quality `high`); the API key was never
printed, logged or committed. Two sheets, cut into 256 px WebP files with
`platform/ui/scripts/art-cut.py` (adapted from the TrickTic CRM's cutter: the
white background becomes transparent with a soft edge so the pictures sit
cleanly on dark themes too).

The style lock, appended to every prompt word for word (the CRM's approved
recipe, so the sets match across products):

> all in one consistent style: soft matte clay material, rounded friendly
> chunky shapes, gentle studio light from the top-left, slight three-quarter
> view, no cast shadows, isolated on one plain pure white background. Pastel
> palette like a set of clay icons that already includes a dusty-blue pair of
> speech bubbles, an orange stopwatch, a red horseshoe magnet and a sage-green
> inbox tray. Premium iOS icon style, same size and same camera angle for every
> icon. No text, no letters, no numbers, no logos.

| Sheet | Subjects (prompt) | Files |
| --- | --- | --- |
| 1, a 3 × 3 grid | a dusty-blue open book with a coral ribbon bookmark; a sage-green rounded video screen with a cream play triangle; a navy-blue graduation cap with a mustard tassel; a cream certificate scroll with a coral rosette ribbon seal; a mint-green clipboard with three cream check marks; a stack of three golden coins beside a small teal wallet; a peach paint palette with a small lilac brush; a dusty-blue closed envelope with a small cream paper plane above it; a coral and cream rocket tilted upward with a small puff of cloud | `book`, `video`, `cap`, `certificate`, `quiz`, `payments`, `branding`, `email`, `launch` |
| 2, a 2 × 2 grid | a mustard magnifying glass with a dusty-blue handle; an unplugged coral power plug and a cream socket with a small gap between them; a sage-green padlock with a golden key beside it; a small terracotta flower pot with a fresh mint-green sprout of two leaves | `search`, `unplugged`, `lock`, `sprout` |
| 3, a 3 × 2 grid | a dusty-blue globe with sage-green continents on a small cream stand; three small rounded clay people figures standing together, one coral, one dusty-blue, one mustard; a cream invitation ticket with a coral ribbon and a small golden star; a sage-green shield with a cream check mark; a cream document page with a small golden balance scale in front of it; a dusty-blue gear with a small cream centre | `globe`, `people`, `ticket`, `shield`, `legal`, `gear` |

### One meaning per picture

Each picture means one thing on every screen, owner and learner alike, so a
picture can be read before its words. Use a picture only for its meaning below;
never for its look, and never because a place "needs a picture".

| Picture | Means (use it for) | Never for |
| --- | --- | --- |
| `book` | Courses and lessons: the catalog, a course list, no courses yet, adding a course, a bundle of courses | reading in general, documents, legal text (`legal`), help |
| `video` | Recorded video: video lessons, continue watching, video and file storage | live sessions, screens in general |
| `cap` | Learning progress: finishing a lesson or a course, completion rates, graduating, the learner's own "my learning" | learners as people or their count (`people`), enrolments, granting access |
| `certificate` | Certificates earned and issued | completions without a certificate (`cap`), legal pages |
| `quiz` | Quizzes, assignments and checking a learner's answers | forms or checklists in general, setup steps |
| `payments` (coins) | Money: payments, sales, revenue, prices, payouts, connecting a payment service | coupons and discounts (`ticket`), counts of orders that are not about money, "paid" states |
| `branding` | The school's look: colours, logo, theme | site pages, content |
| `email` | E-mail: broadcasts, e-mail sending set-up, a message that went out by e-mail, unsubscribing | notifications inside the app, invitations as a people action (`people`) |
| `launch` (rocket) | Going live: publishing a course, opening the school (the last setup step) | creating something new, counts, queues, paid orders, "times used", saving a draft |
| `search` | Nothing found: no results, a page that does not exist | a search box (that is a lucide icon) |
| `unplugged` | Something is broken or disconnected: an error, a failed service check | an empty list, a service that was never connected yet |
| `lock` | Signing in and keys: the sign-in pages, passwords, sessions, access tokens, a locked lesson, secure checkout | privacy and who may join (`shield`) |
| `sprout` | An empty start: a first, empty list with nothing made yet, the first step of growth | errors, "no results" (`search`) |
| `globe` | The web address and languages: languages, region, the school's own address and domain | webhooks, integrations, "the internet" in general |
| `people` | People and learners: accounts, learners and their counts, enrolments, groups, team and roles, inviting people, affiliates | learning progress (`cap`) |
| `ticket` | Coupons and discounts: a coupon list, creating a coupon, an offer's discount | invitations (`people`), events, tickets to live sessions |
| `shield` | Protection: who may join, two-step verification, personal data and privacy requests, a healthy system | sign-in and passwords (`lock`) |
| `legal` | Legal pages: terms, privacy policy, refunds policy | personal data requests (`shield`) |
| `gear` | Settings: a school or service setting with no picture of its own topic | anything with a topic picture above |

Rules that follow from the table:

- **A button whose action has no picture of its own gets none.** The main
  button carries a picture only when its action is one of the meanings above
  ("Publish" gets `launch`, "Create coupon" gets `ticket`, "Invite people" gets
  `people`); "New webhook", "Save", "Export" and the like get no picture.
- **Courses show their own cover** (`Cover`), never a 3D picture standing in
  for a specific course.
- If no picture fits a count card or a panel, use a lucide icon or none; do not
  borrow a picture with another meaning.
- A new meaning needs a new picture: generate it (below) and add a row to the
  table in the same change.

To add pictures, generate a new sheet with the same style lock and subjects
named by object and colour, cut it with the script, and add a row above.

## No background photos

The eight material photos (wood, plaster, stone, marble) that stood behind the frames
until December 2026 were removed with the course-platform direction: course products
put their pages on a plain canvas, and the photos came from the CRM's look. See the
[direction](direction.md).

## Fonts

| Font | Use | Source | Licence |
| --- | --- | --- | --- |
| Wix Madefor Text (variable) | Latin-script pages (English and the Latin community languages) | `@fontsource-variable/wix-madefor-text`, bundled and served by the app itself | SIL Open Font License 1.1 |
| Rubik (variable) | Hebrew, Arabic and Russian pages | `@fontsource-variable/rubik`, bundled and served by the app itself | SIL Open Font License 1.1 |
| Frank Ruhl Libre, Assistant | The rejected "Editorial" direction, gallery only | `@fontsource-variable/*` (gallery dev dependency) | SIL Open Font License 1.1 |
| Fredoka | The rejected "Clay" direction, gallery only | `@fontsource-variable/fredoka` (gallery dev dependency) | SIL Open Font License 1.1 |

No font is loaded from a third-party server.

## Icons and components

- Line icons: [Lucide](https://lucide.dev) (`lucide-react`), ISC licence.
- Components: adapted from [shadcn/ui](https://ui.shadcn.com) (MIT) with its
  Base UI variant, on [Base UI](https://base-ui.com) (MIT). Toasts:
  [Sonner](https://sonner.emilkowal.ski) (MIT).
- The Google mark on the gallery's sign-in demo follows Google's sign-in
  branding guidelines and appears only on "Continue with Google".

Nothing was copied from LearnHouse: its screenshots were looked at for the
quality level only.

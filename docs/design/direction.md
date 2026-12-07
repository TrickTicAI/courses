# Visual direction: a course platform

Set on 2026-12-03, after the maintainers judged that the look copied
from the TrickTic CRM does not fit a course platform: its background photos, frosted
bars, sidebar on a photo, paper panels and setting rows, and its column positions and
sizes. The learner screens redesigned on 2026-12-01 were rated great and set
the tone; this direction extends them to every frame.

On 2026-12-05 the maintainers based the look on [LearnHouse](https://github.com/learnhouse/learnhouse),
an open-source course platform, adjusted with our icons, pictures and brand colours, and
approved the finished design for every frame. LearnHouse is licensed AGPL-3.0, so its look
is re-created in our own code; no LearnHouse source is copied.

## What stays ours

- **The creator's brand leads on customer pages.** One colour per school (`site.brandColor`)
  fills the main button, links, the current place, progress and focus; everything else is
  neutral. Shades and text colours are derived with AA contrast
  ([building screens](building-screens.md#colour)). The owner area, builder and wizard stay
  neutral (`--brand` is the text colour there); only the school's mark keeps its colour
  (`--school`).
- **lucide icons and the 3D clay pictures**, in page headers, the sign-in panel, empty states,
  errors and the one main filled button of a screen.
- Light and dark themes, Hebrew and Arabic right to left.

## What changed

- **LearnHouse's surfaces**: a light-grey canvas (near-black in dark) with white cards, thin
  edges and soft shadows; no frosted glass, paper or background photos. The owner's
  background setting and the eight photos are gone.
- **Type**: Wix Madefor Text for Latin script, preloaded on Latin-script pages; Rubik stays
  for Hebrew, Arabic and Russian.
- **A course without a cover** gets a generated cover in the brand colour with one of the
  3D pictures, chosen from its name. The name is never printed on the cover, because the
  card already shows it beside the cover.
- **Tabs that do not fit** (a phone, the eight lesson languages) become one dropdown of the
  same tabs; long phone tab bars end in More.

## Grounded in running course products

The references are screenshots of LearnHouse running locally and of live course schools,
taken on 2026-12-03 and 2026-12-05. They are kept with the maintainers' design review, not in this
repository, because they show other products.

| Kind of screen | Looked at | Adopted pattern | Why |
| --- | --- | --- | --- |
| Public home | LearnHouse home, Thinkific and Kajabi school homes, campus.gov.il (Hebrew) | White sticky header (mark, the main places, a course search, language, theme, sign in and sign up); a centred hero with the school's picture and one main button; the courses; a light footer with the legal pages. Owner-built pages use the same frame | LearnHouse's storefront is calm and lets the courses lead; the hero is where the school's colour and picture go. In Hebrew the whole page mirrors |
| Catalogue | LearnHouse courses, Teachable and Thinkific collections | A clay-picture page header and a search, then cards with a 16:9 cover, the name, two lines, the size and the price. One course is a compact horizontal feature (a short row with a small picture on a phone); the grid returns with three or more | The same card in every product; a lone small card in an empty grid looked broken |
| Course page | LearnHouse, Teachable, Udemy, Maven | The cover and title, a buy panel beside them that stays in view, and the chapter outline as an accordion; each lesson row shows its kind and whether it is open | The sales-page shape buyers know, in LearnHouse's cards |
| Offers | Teachable bundles, Kajabi offer checkout | A page header with its picture, then one card per offer: its kind, name, a ticked list of the courses it opens, and its own checkout | Bundles sell what is inside, so the list leads |
| Live sessions | Maven events, LearnHouse | Date-led rows (a calendar leaf, the name, the time, join and add to calendar), one empty card when nothing is scheduled | Event pages list sessions by date |
| Certificate check | Accredible, Coursera verification pages | A "Valid" chip and the course as the title, the certificate as a light sheet in both themes, its number on one line, and a share card | Someone checking a certificate wants the status and the document at a glance |
| Terms, privacy, accessibility | Teachable and Maven school legal pages | One reading column on a white card under a page header, the three pages linked together | Legal text is read, not scanned |
| Sign-in, sign-up, password, e-mail links | LearnHouse sign-in, Thinkific, Kajabi | A split screen: the form on one side, a panel in the school's soft colour with its picture, name and promise on the other; the school's header with a way home; on a phone the panel shrinks to a coloured band. Unsubscribe and stop-reminder pages use the same layout with one red button | LearnHouse's sign-in, without a photo; the panel keeps it the school's own |
| Learner screens | LearnHouse dashboard and lesson player, Teachable and Thinkific | The learner frame: the product header, "continue learning" first, courses with progress; the player with the outline beside the lesson | The frame changes here and carries to every learner screen |
| Owner screens | LearnHouse admin, Teachable, Kajabi | A dark side rail with grouped links (system tools folded under Advanced), the page title with its main action, white cards and tables on the canvas; on a phone, bottom tabs ending in More | LearnHouse's back office: calm working screens that look different from the storefront. Each owner screen is redesigned in this frame |
| Setup wizard | LearnHouse onboarding, Teachable, Kajabi | Full screen with no site navigation: the school's mark in a slim header, a numbered step list with done and later states beside one step card, "Step 2 of 5" and a bar on a phone | One step at a time, with the way through always in view |

## Rejected

- **The CRM look** (background photos per theme, frosted bars and panels, paper sheets,
  the CRM's columns and gutters): a tool for running a business, not a place to learn.
  It made public and learner pages feel like an office app.
- **The first direction** (2026-12-03: brand-coloured title bands, a centred sign-in
  card inside the site, a white owner sidebar): replaced by the LearnHouse base on the
  maintainers' request.
- **Daylight's alternatives** from 2026-12-01, kept in the gallery at
  `/<locale>/directions/<name>/home`: *Editorial* (serif headings, courses as ruled rows)
  imposed one personality on every school; *Clay* (brand-filled hero, big rounded cards)
  was too loud for working screens.

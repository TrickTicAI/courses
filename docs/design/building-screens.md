# Building screens from the shared pieces

Every screen in `apps/web` and `modules/*` is built from `@platform/ui`. A
screen that only composes these pieces meets the design standard, works in
Hebrew and dark mode, and follows the school's brand colour without any styles
of its own. When a screen needs something the pieces lack, add it to
`platform/ui` first (with its gallery demo), then use it.

The look and the reasons for it are in [direction.md](direction.md); the
pictures, fonts and icons in [assets.md](assets.md); the package itself in
[platform/ui/README.md](../../platform/ui/README.md).

## What is already wired

`apps/web` depends on `@platform/ui`, imports its stylesheet in
`app/[locale]/base.css`, and mounts it in `app/[locale]/layout.tsx`:

- `<BrandStyle color={await getSetting('site.brandColor')} />` in `<head>`:
  the school's colour, read from settings on every request, so a change in the
  setup wizard restyles the whole interface without a rebuild.
- `<AppUiProvider locale>` around the page: the page's direction for menus and
  arrow keys, the design system's own words in the page's language, Next's
  `Link` for every shared link, the tooltip delay and the toast region.

- `platform/frame` wraps a page in its frame with the school's brand, every
  module's navigation for that area and the signed-in person's menu:
  `<AdminFrame locale path="/admin/coupons">` (owners and admins; learners
  see a forbidden page, visitors are sent to sign in), `<LearnerFrame>` and
  `<PublicFrame>` (header and the footer's legal links). Import each from its
  own file (`platform/frame/admin`, `/learner`, `/public`): a server module
  that imports a frame puts that frame's client code into the page's first
  load even when it is not rendered. The layout also
  applies the person's theme (the `courses-theme` cookie the profile writes)
  and the school's favicon and title.

A module's screen therefore imports and renders:

```tsx
import { Button, Container, PageHeader, Section, art } from '@platform/ui';

export default function CouponsPage() {
  return (
    <Container size="wide" className="flex flex-col gap-8 py-8">
      <PageHeader title={t('title')} actions={<Button variant="primary" art={art.payments}>{t('new')}</Button>} />
      <Section title={t('active')}>…</Section>
    </Container>
  );
}
```

## Rules

1. **Only tokens.** Colours, sizes, radii, shadows and timings come from the
   theme: `bg-surface`, `text-fg-2`, `border-line`, `bg-brand`, `text-danger`,
   `rounded-lg`, `shadow-float`, `text-sm`, `duration-(--motion-fast)`.
   Tailwind's stock palette (`bg-gray-100`, `text-white`) is switched off and
   renders nothing. No arbitrary values (`text-[13px]`, `w-[312px]`,
   `bg-[#f5f5f5]`), no inline styles with literal values, no CSS files with
   literal colours or font sizes. A layout template may use an arbitrary value
   when it holds no pixels (`lg:grid-cols-[minmax(0,1fr)_22rem]`).
2. **Shared pieces as they are.** Never restyle a button, field, menu or row
   with extra classes that change how it looks; spacing and width classes are
   fine. Never import Base UI, Radix or Sonner directly: use the wrapper.
3. **One main action per region.** `Button variant="primary"` (with its 3D
   picture where the screen has one) appears once per page header, dialog or
   form; everything else is `secondary`, `ghost` or `plain`. Ending something
   (delete, cancel a subscription) is `danger` in the confirming dialog and
   `danger-ghost` where it starts.
4. **A link is a link.** Navigation uses `LinkButton`, `UiLink` or the menu's
   `DropdownMenuLinkItem`, never a `<Link>` wrapped around a `<Button>`.
5. **Pages have titles.** Every route exports `generateMetadata` with a title,
   and every page renders exactly one `h1` (`PageHeader`, `StatusPage`, or a
   hero). Parts of a page are `Section`s (`h2`).
6. **Hebrew is first-class.** Use logical utilities only (`ms-`, `me-`, `ps-`,
   `pe-`, `start-`, `end-`, `text-start`, `border-s`); never `ml-`, `left-`,
   `text-left`. Arrows and chevrons that point a direction get
   `className="icon-dir"` so they mirror in Hebrew. Wrap Latin runs, numbers
   with signs, phones, e-mails, codes and file names in `<Ltr>` so they keep
   their direction and never wrap. Every visible word goes into both
   `messages/en.json` and `messages/he.json`.
7. **Accessible by construction.** Put every control in a `Field` with a
   `FieldLabel` (errors in `FieldError` are announced); give icon-only buttons
   `IconButton label=…` or an `aria-label`; never put a click handler on a
   `div`. Anything shown on hover is also shown on focus.
8. **Phones.** Lists use `DataTable` (it stacks into cards under 40rem of its
   own width: the name first, at the same start as the labels under it, and
   every value at one x), filters and long menus open as `Sheet side="bottom"`, nothing
   may scroll sideways. Section pickers (`Tabs`, `AreaTabs`, `ViewTabs`) handle
   the phone themselves: up to four tabs that run a little past the edge scroll
   inside their capsule; more or longer ones become one button with the current
   tab that opens a bottom sheet listing them all (with counts), the current one
   checked. Never put a native `<select>` in for them. `StatRow` lays its tiles
   two across on a phone as compact tiles. The frames already add bottom tabs.
9. **Colour has meaning.** Status colours appear as a `Badge` or an `Alert`,
   never as decoration. Colour on customer pages comes from the brand wash
   (`bg-brand-wash`, `Cover`) and the 3D pictures (`art.*`), each picture
   meaning one thing everywhere ([assets.md](assets.md)).
10. **Results are toasts, states are inline.** After an action, `toast()`
    says what happened unless the change is already in view; a lasting state
    (not configured, test mode) is an `Alert` inside the part it is about.

`node platform/ui/scripts/check-design-tokens.mjs` enforces rules 1 and 2 in
Validate. A line that truly needs a literal (a third party's own mark colour)
carries `// design-tokens-ignore: <reason>`; review those like code. The one
palette outside the tokens is the services' brand colours inside `ServiceMark`
(`platform/ui/src/components/service-mark.tsx`); feature code never writes a
service's colour itself.

## The pieces

| Need | Use |
| --- | --- |
| The page's frame | `PublicHeader` and `PublicFooter` (public site), `LearnerShell` (signed-in learner), `AccountLayout` with `AccountCard` (the learner's account pages), `AdminShell` (owner and admins), `WizardLayout` (setup steps), `AuthCard` inside the public frame (sign-in, sign-up, reset), `PlayerLayout` with `LessonOutline` (taking a course), `ErrorPage` and `NotFoundPage` |
| Owner screens | `PageBar` (the title line: title, ⓘ, meta, actions) and `PageBody` for an admin page; `Panel` (a white sheet: 3D picture or icon, title, count, ⓘ, action, `toolbar`, `footer`, `flush` for tables); `StatRow` (count cards in full rows; two across on a phone); `FieldGrid` (fields two across); `PageColumns` (the work beside a sticky side column); `ChoiceCard` (one of a few equal services; its `mark` is a `ServiceMark`); `ServiceMark` (an outside service's mark on a rounded tile in its brand colour: `service="stripe" | "grow" | "google" | "bunny" | "mux" | "cloudflare" | "s3" | "smtp" | "local"`, `size` `sm`/`md`/`lg`, `withName` to write the name after it, `name` for a localized name such as "This server", `decorative` beside a written name); `SettingRows` and `SettingRow` (label and ⓘ at the start, the control at the end); `OptionTile` in a `TileGrid` (a part of the page with its picture and its state dot); `AreaTabs` (an area's sections as one frosted capsule; on a phone it scrolls or becomes a section picker sheet), `ViewTabs` (a list's saved views with counts, the same on a phone), `SectionPicker` (the phone's current-section button and its bottom sheet, used by the tabs); `Workbench` with `WorkGroup` and `WorkRow` (the list beside the open object) and `FindPill` (the search on its white field); `Stage` (a live preview in a quiet tray with its "how it looks" header at the top start, so its top lines up with the work beside it); `FactList` (a record's label and value pairs); `InfoTip` (ⓘ) |
| Page width and title | `Container` (`page`, `wide` for admin, `prose` for reading), `PageHeader` (title, meta, actions, crumb) |
| Public pages | `PageBand` (a page's title band on the school's wash), `HeroArt` (the home's 3D picture), `CtaBand` (the closing ask), `FeatureList` (3D pictures with a title and a line) |
| A titled part | `Section` (icon and title on one line, description, action at the line's end) |
| Actions | `Button` (`primary`, `secondary`, `ghost`, `plain`, `inverse`, `danger`, `danger-ghost`, `link`; sizes `sm`, `md`, `lg`, `icon-sm`, `icon`; `art`, `block`), `LinkButton`, `ButtonGroup`, `IconButton` |
| Forms | `Form`, `FormSection`, `FormRow`, `FormActions`, `Field`, `FieldLabel`, `FieldDescription`, `FieldError`, `FieldInline`, `Fieldset`, `Input`, `Textarea`, `Select`, `Checkbox`, `RadioGroup`, `Radio`, `RadioCard`, `Switch`, `FileUpload` |
| Windows and menus | `Dialog`, `Sheet` (`end`, `start`, `bottom`), `Popover`, `DropdownMenu` (items, links, radio, checkbox, submenus), `Tooltip` |
| Feedback | `toast()`, `Alert`, `Badge`, `Progress`, `ProgressRing`, `Skeleton`, `Spinner`, `EmptyState` |
| Navigation | `Breadcrumb`, `Pagination`, `Tabs` (capsule or line; on a phone a row that does not fit scrolls in its capsule when it has four tabs or fewer, otherwise it becomes one button opening a bottom sheet of the same tabs), `Accordion`, `Avatar` |
| Data | `DataTable`, `StatTile`, `Card` (`CardHeader`, `CardBody`, `CardFooter`), `Cover` |
| Content | `Prose` (rich text from the editor or Markdown), `VideoFrame` (YouTube, Vimeo or an embed, loaded on play), `Ltr` |
| Brand and pictures | `BrandStyle`, `deriveBrand`, `art` |

Every piece is shown in the gallery with its states in both languages:
`pnpm --filter @platform/ui dev:gallery`, then open `/en/` or `/he/`.

## Frames and surfaces

Every frame stands on the plain `canvas`; there are no background photos, frosted bars or
panels on a picture. The [direction](direction.md) records which course products each
frame follows.

- **Public site** (`PublicFrame`: `PublicHeader`, `PublicFooter`): a white header with the
  school's mark, its places with the current one underlined, the language and, at the
  end, sign in and an outlined "create an account" (inside the phone menu on a phone), so
  the page's own main button stays the only filled one. A page opens with a `PageBand` (the school's soft
  `brand-wash` across the width with the title, one line and its actions or search),
  then its content on the canvas, and may close with a `CtaBand`. Courses show as a
  `CourseGrid` (a whole row each for one or two courses, cards for more).
- **Sign-in and the pages around it**: the public frame (without its sign-in corner) and
  one `AuthCard` on the wash: the 3D picture, the title and the form, and the way to the
  other form under the card.
- **Learner** (`LearnerShell`): the white product header and bottom tabs on a phone. The
  header holds the five places where they learn (home, my courses, the catalogue, live
  sessions, certificates); everything about their account (profile, plans, affiliate link,
  personal data) is in the account menu. Under `xl` the places drop their icons, and the
  school's name never shrinks for them. Places
  that do not fit the header move into a "More" menu at its end; the bottom bar holds five
  tabs at most, the rest behind a "More" tab, each with its navigation entry's `short`
  label when it has one ("Live" for live sessions). The current place always stays visible. A
  few short links that belong together (the legal pages) use `NavLinks wrap` and wrap
  onto a second line instead of hiding one behind "More".
- **Learner account** (`AccountFrame` in `platform/frame/learner`, built on `AccountLayout`):
  the person and the account's places in a column at the start (capsules above the title
  on a phone), the page's title beside them, and each part as an `AccountCard` (a white
  card with its picture, title, one line and its actions on a quiet footer; `tone="danger"`
  for deleting the account). Labels sit above their fields, not in setting rows.
- **Owner** (`AdminShell`): a dark side rail with the school's mark, grouped places (system
  tools folded under Advanced) and the account at its foot; on a phone a top bar and bottom tabs
  ending in More. An owner page is `PageBar` (title, ⓘ, count, one line, its actions: one filled
  main button with its 3D picture) then `PageBody`, and each page takes the shape of its job.
  The page's description goes behind the title's ⓘ (`PageBar info={…}`), not in a helper line;
  `meta` is for one short fact (a state, "saves automatically"), never a sentence about the page:
  - *a list of things*: an optional `StatRow` of count cards, then one `Panel flush` with its
    count, a `toolbar` (the search pill, saved views, a filter icon) and a `DataTable` or rows;
    creating opens a `Dialog` (a bottom `Sheet` on a phone);
  - *a record*: `PageColumns`, the work beside a side column of facts;
  - *settings*: tabs under the title, `Panel`s with a `footer` save bar and `FieldGrid` fields,
    on/off as a `Switch` on its label's line, and the live preview in the `PageColumns` aside;
  - *a choice between equal services* (payment providers, file storage): `ChoiceCard`s side by
    side;
  - *a dashboard*: count cards and charts that say what they show in one sentence.
  Empty states sit inside their panel. `SettingRows` and `OptionTile` remain for the learner's
  profile and are not used on owner pages.
- **Course builder** (`BuilderShell`) and **setup wizard** (`WizardLayout`): no site
  navigation; a slim top bar, the work as one white sheet in the middle, actions in a
  bottom bar. The wizard shows its numbered steps across the top on a computer and a
  progress bar on a phone.

Sheets are white (`bg-surface`) with a hairline (`ring-line`, `border-line`); form fields
are `bg-field`. Only what floats casts a shadow.

## Colour

The theme has two layers:

- **Neutrals and status colours** are fixed in `platform/ui/src/styles/tokens.css`
  for light and dark. Every text colour passes 4.5:1 on every surface; a unit
  test checks it.
- **The brand** comes from one setting. `deriveBrand` (in
  `platform/ui/src/lib/brand.ts`) computes, per theme, the fill of the main
  button and its hover and press shades, the text on it (white when it reads,
  otherwise the colour is darkened slightly, otherwise dark text), the link
  colour, a soft tint for selections and the focus ring, each with WCAG AA
  contrast against every surface. A unit test runs it over 444 colours.

| Token | Use |
| --- | --- |
| `canvas`, `surface`, `surface-2`, `surface-3` | The page behind, sheets and cards, a quiet fill or hover, a pressed or selected fill |
| `line`, `line-strong` | Hairlines, dividers and outlined buttons |
| `line-field` | The edge of a form field, check box, radio and switch: 3:1 against the surface and the canvas (WCAG 1.4.11) |
| `fg`, `fg-2`, `fg-3` | Primary text, secondary text, meta and placeholders |
| `brand`, `brand-hover`, `brand-press`, `on-brand` | The main action and its text |
| `brand-text`, `brand-soft`, `on-brand-soft`, `brand-wash`, `ring` | Links, a selected chip or place, the customer pages' wash, focus |
| `success`, `warning`, `danger`, `info` and their `-soft` | Status words and badges, alerts (an info alert takes the brand's wash instead, so it does not bring a second colour) |
| `danger-fill`, `on-danger` | The one red button |
| `media`, `on-media`, `scrim` | Video, text over pictures, the backdrop behind windows |
| `field` | A form field's fill |

Type sizes: `text-xs` 12, `text-sm` 13, `text-base` 15 (body), `text-md` 17
(reading, leads), `text-lg` 20 (section titles), `text-xl` 24 (page titles on
a phone), `text-2xl` 32 (page titles), `text-3xl` 44 (heroes); weights 400,
500, 600. Radii `rounded-xs` to `rounded-2xl`, pills `rounded-full`. Shadows
only on what floats: `shadow-float` (menus, toasts), `shadow-overlay`
(windows), `shadow-glow` (the main button).

## Testing a screen

Feature screens are tested in the app with Playwright in English and Hebrew,
as the platform's tests do. The design system's own browser tests run on the
gallery: `pnpm --filter @platform/ui test:gallery` (in the pinned Playwright
image, so screenshots compare across machines) checks every component, the
frame and the example screens in both languages, both themes, desktop and
phone: screenshots, axe with no serious violations, no sideways scroll, one
`h1`, a title, and keyboard behaviour (focus trap, arrow keys, focus rings,
reduced motion). After an intended visual change, run it with
`--update-snapshots` and review the changed pictures in the pull request.

## Known limits

- **An intermittent hydration mismatch in production builds.** Under heavy
  parallel load (16 browsers at once), about 1 load in 100 of the static
  gallery built with Turbopack, and 5 in 100 built with webpack, report React
  error 418 ("server rendered HTML didn't match the client"). React recovers by
  rendering on the client; the element tree after recovery matches the server's
  exactly, nothing is inserted into the page before hydration, the toast
  library was ruled out, and development builds never show it. The gallery
  tests record it as an annotation instead of failing; any other page error
  fails them. The app (`apps/web`, built with webpack) may show the same; it is
  worth a look when the feature screens land.

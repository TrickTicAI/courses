# @platform/ui

The design system: theme tokens, a run-time brand colour, components built on
shadcn/ui and Base UI, the screen frame, 3D pictures, and a gallery that shows
all of it in English and Hebrew, light and dark, desktop and phone. How screens
use it: [docs/design/building-screens.md](../../docs/design/building-screens.md).

```
src/
  styles/     index.css (the one stylesheet), tokens.css, theme.css (Tailwind), base.css, prose.css
  lib/        brand.ts (brand colour engine), brand-style.tsx, provider.tsx, strings.tsx, link.tsx, utils.ts
  components/ buttons, fields, choices, select, overlays, menus, tabs and accordion, feedback,
              navigation, data, layout, media
  frame/      public header and footer, learner, admin, wizard, sign-in, lesson player, error pages
  art/        13 3D clay pictures (docs/design/assets.md)
  messages/   the design system's own words, en and he
gallery/      a Next.js app (static export) showing every piece and the example screens
tests/unit/   brand contrast, token sheet and design-token check tests (Vitest)
tests/gallery/ screenshots, axe and keyboard tests (Playwright)
scripts/      check-design-tokens.mjs, gallery-tests.sh, art-cut.py
```

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm --filter @platform/ui typecheck` | Type-checks the package, gallery and tests |
| `pnpm --filter @platform/ui test` | Unit tests: brand contrast over 444 colours, the token sheet, the token check |
| `pnpm --filter @platform/ui dev:gallery` | The gallery at `http://localhost:3000/en/` (`/he/` for Hebrew); `?theme=dark`, `?brand=be185d` |
| `pnpm --filter @platform/ui test:gallery` | Builds the gallery and runs the browser tests in `mcr.microsoft.com/playwright:v1.65.1-noble` (needs Docker); add `--update-snapshots` to accept intended changes |
| `node platform/ui/scripts/check-design-tokens.mjs` | Fails on literal colours, sizes and off-system styles in `apps`, `modules` and `platform` outside `platform/ui` |

Validate runs the unit tests, the token check and the gallery tests.

## Using it in an app

`apps/web` already does this:

1. Depend on `"@platform/ui": "workspace:*"` and list it in `transpilePackages`.
2. In the global CSS: `@import '@platform/ui/styles.css';` and `@source` the
   folders whose files use Tailwind classes.
3. In the root layout: `<BrandStyle color={brandColor} />` in `<head>` and a
   client `UiProvider` with the locale and the app's `Link`.

Server components may import from `@platform/ui`; interactive pieces carry
their own `"use client"`.

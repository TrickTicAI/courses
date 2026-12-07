# Project website

The public website and documentation of TrickTic Courses, built with
[Astro](https://astro.build) and [Starlight](https://starlight.astro.build).
It is its own pnpm root (`pnpm-workspace.yaml` here), so its dependencies never
touch the product workspace or the root `pnpm-lock.yaml`.

| Path | What it is |
| --- | --- |
| `src/content/docs/index.mdx`, `he/index.mdx` | Home page in English and Hebrew (right to left) |
| `src/content/docs/compare.md` | Comparison with other course platforms; keep it dated and honest |
| `scripts/sync-docs.mjs` | Copies `docs/` (without `docs/internal`), `CHANGELOG.md`, the screenshots in `docs/images/screenshots` and a few product pictures into the site before each build, and rewrites relative `.md` links |
| `src/components/` | Header with the YouTube badge, "Follow along" footer, screenshot and feature cards |
| `budgets.json` | Compressed bytes and requests per page on a first visit |
| `check.sh` | Build, link check, axe accessibility and budgets; CI runs it from `.github/workflows/website.yml` |

The docs are written in English; Hebrew pages under `/he/docs/` show the English
text with a notice until they are translated.

## Run it

```sh
cd website
pnpm install
pnpm dev            # http://localhost:4321/tricktic-courses/
./check.sh          # everything CI checks
```

`SITE_URL` (origin) and `SITE_BASE` (path, `/` for a custom domain) set where
the site lives; the default is the GitHub Pages project site
`https://trickticai.github.io/tricktic-courses/`.

Home page screenshots fall back to older or other-language files when a
`<name>-<en|he>.png` is missing, so the site builds before new screenshots land.
To save pictures of the built home page: `SITE_SCREENSHOTS_DIR=/tmp/shots pnpm exec playwright test screenshots`.

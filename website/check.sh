#!/usr/bin/env bash
# Build and check the project website: build, links, accessibility and size budgets.
#   website/check.sh                       all checks
#   WEBSITE_INSTALL_BROWSER=1 check.sh     also download Playwright's Chromium (CI)
#   SITE_URL / SITE_BASE                   where the site will live (default GitHub Pages project site)
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

step() { printf '\n== %s\n' "$1"; }

step 'Install (frozen lockfile, own pnpm root)'
pnpm install --frozen-lockfile

step 'Build (sync docs/ and CHANGELOG.md, then Astro)'
pnpm run build

step 'Internal links (external links are listed, not fetched)'
node scripts/check-links.mjs

if [[ ${WEBSITE_INSTALL_BROWSER:-} == 1 ]]; then
  step 'Install Chromium for Playwright'
  pnpm exec playwright install ${WEBSITE_BROWSER_DEPS:+--with-deps} chromium
fi

step 'Accessibility (axe, WCAG 2.2 AA, en and he, light and dark) and byte budgets'
CI=${CI:-1} pnpm exec playwright test

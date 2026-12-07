/**
 * Every page in both themes, as the person who would open it, against WCAG 2.2 AA (axe-core),
 * plus the integration checks that fall between modules: no dead links, no leftover message keys
 * or placeholder text, and nothing that scrolls sideways on a phone. Pages come from the app
 * folder (lib/screens.ts), so new routes are covered automatically.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { locale, watch, problems, expectNoProblems, hydrated } from './lib/journey';
import { people, screens, type Audience } from './lib/screens';

const themes = ['light', 'dark'] as const;
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
// Text a stranger should never read: raw message keys, unfilled values and drafting leftovers.
const LEFTOVERS = [
  /\b(?:core|courses|billing|coupons|orders|analytics|accounts|settings|setup|sample|pages|broadcasts|privacy|import-export)\.[a-z][A-Za-z]+(?:\.[A-Za-z]+)+\b/,
  /\{[a-z][A-Za-z]*\}/,
  /\b(?:undefined|NaN|null)\b/,
  /\[object Object\]|Invalid Date|lorem ipsum|\bTODO\b|\bFIXME\b|\bTBD\b/i,
];

let world: Awaited<ReturnType<typeof people>>;
// Links seen on the pages, kept in a file: a failed page restarts the worker.
// One file per page and locale, written whole and renamed into place: workers in parallel (and both
// locales' runs) never write the same file, so none is ever read half-written.
const linkDir = (process.env.E2E_OUTPUT ?? 'test-results/e2e') + '/links';
const links = (): Record<string, Audience> =>
  existsSync(linkDir)
    ? Object.assign(
        {},
        ...readdirSync(linkDir)
          .filter((name) => name.endsWith('.json'))
          .map((name) => JSON.parse(readFileSync(linkDir + '/' + name, 'utf8')) as Record<string, Audience>),
      )
    : {};
const keepLinks = (route: string, seen: Record<string, Audience>) => {
  mkdirSync(linkDir, { recursive: true });
  const file = `${linkDir}/${locale}-${encodeURIComponent(route)}.json`;
  writeFileSync(file + '.tmp', JSON.stringify(seen));
  renameSync(file + '.tmp', file);
};

// Each page reports on its own; the link check runs last with what the pages collected.
test.describe.configure({ timeout: 60_000 });
test.beforeAll(async ({ browser }) => {
  world = await people(browser);
});
test.afterAll(async () => {
  for (const context of Object.values(world?.contexts ?? {})) await context.close();
});
test.afterEach(expectNoProblems);

async function open(context: BrowserContext, theme: (typeof themes)[number], path: string) {
  const host = new URL(test.info().project.use.baseURL!).hostname;
  await context.addCookies([{ name: 'courses-theme', value: theme, domain: host, path: '/' }]);
  const page = await context.newPage();
  watch(page);
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  const response = await page.goto(path);
  await settle(page);
  // The localized "page not found" screen answers 404 on purpose; every other page must load.
  if (path.endsWith('/no-such-page')) expect(response?.status(), path).toBe(404);
  else expect(response?.status(), path).toBeLessThan(400);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  return page;
}

/** Wait until the page has painted its data: fonts loaded and no request in flight for a moment. */
async function settle(page: Page) {
  await page.waitForLoadState('load');
  await hydrated(page);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('networkidle', { timeout: 2000 }).catch(() => undefined);
}

async function audit(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const report = results.violations.map((v) => ({
    rule: v.id,
    impact: v.impact,
    help: v.help,
    nodes: v.nodes.slice(0, 5).map((n) => ({ target: n.target.join(' '), summary: n.failureSummary?.split('\n')[1]?.trim() })),
  }));
  expect(report, 'WCAG 2.2 AA violations on ' + page.url()).toEqual([]);
}

for (const screen of screens) {
  for (const theme of themes) {
    test(`${screen.route} passes WCAG 2.2 AA (${locale}, ${theme})`, async () => {
      const path = world.at(screen.route);
      const page = await open(world.contexts[screen.audience], theme, path);
      await audit(page);
      if (theme === 'light') {
        const text = await page.locator('body').innerText();
        for (const pattern of LEFTOVERS) expect(text, 'leftover text on ' + path).not.toMatch(pattern);
        const seen: Record<string, Audience> = {};
        for (const href of await page.locator('a[href^="/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')!)))
          if (!href.startsWith('/api/')) seen[href.split('#')[0]!] ??= screen.audience;
        keepLinks(screen.route, seen);
        // On a phone nothing scrolls sideways.
        await page.setViewportSize({ width: 390, height: 844 });
        await page.reload();
        await settle(page);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path + ' at 390 px').toBeLessThanOrEqual(0);
        await audit(page);
      }
      await page.close();
    });
  }
}

test('every link on every page leads somewhere', async () => {
  const dead: string[] = [];
  const seen = Object.entries(links());
  for (const [href, who] of seen) {
    const response = await world.contexts[who].request.get(href, { maxRedirects: 5 });
    if (response.status() >= 400) dead.push(`${response.status()} ${href} (as ${who})`);
  }
  expect(seen.length).toBeGreaterThan(10);
  expect(dead).toEqual([]);
  expect(problems).toEqual([]);
});

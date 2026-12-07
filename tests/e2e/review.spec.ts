/**
 * Screenshots for an owner design review, not a check: every page the journey's school serves,
 * as the person who would open it, in both themes at desktop and phone width. Opt-in only:
 *
 *   E2E_ARGS='--project review' tests/e2e/run.sh
 *
 * Pictures go to $E2E_RESULTS/<locale>/review/<route>/<theme>-<width>.png. Before the first
 * picture the school gets more courses, people and sales (lib/review-seed.ts): run this project
 * on its own, never together with the suites that expect the journey's school as it was left.
 */
import { mkdirSync } from 'node:fs';
import { test, type Browser, type BrowserContext } from '@playwright/test';
import { hydrated, locale, sessionFile } from './lib/journey';
import { people, screens, type Audience } from './lib/screens';
import { capture } from './lib/review';
import { once, seedReview } from './lib/review-seed';

const output = (process.env.E2E_OUTPUT ?? 'test-results/e2e') + '/review';
const widths = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
} as const;
const themes = ['light', 'dark'] as const;

let world: Awaited<ReturnType<typeof people>>;
test.describe.configure({ mode: 'parallel', timeout: 180_000 });
test.beforeAll(async ({ browser }) => {
  // One worker seeds while the others wait for it (see once()), which takes longer than a hook's default.
  test.setTimeout(180_000);
  world = await people(browser);
  // A busier school than the journey leaves, so the owner screens show realistic volume.
  await once(() => seedReview(world.contexts.owner.request, world.state));
});
test.afterAll(async () => {
  for (const context of Object.values(world?.contexts ?? {})) await context.close();
});

async function context(browser: Browser, who: Audience, width: keyof typeof widths): Promise<BrowserContext> {
  return browser.newContext({
    locale,
    ...widths[width],
    reducedMotion: 'reduce',
    storageState: who === 'visitor' ? undefined : sessionFile(who),
  });
}

const slug = (route: string) => (route === '/' ? 'home' : route.slice(1).replace(/[[\]]/g, '').replace(/\//g, '_'));

// The wizard redirects once a school is set up; review-wizard.spec.ts walks it on a fresh one.
for (const screen of screens.filter((s) => s.route !== '/setup')) {
  test(`${screen.route} (${locale})`, async ({ browser }) => {
    const path = world.at(screen.route);
    const dir = output + '/' + slug(screen.route);
    mkdirSync(dir, { recursive: true });
    const host = new URL(test.info().project.use.baseURL!).hostname;
    for (const width of Object.keys(widths) as (keyof typeof widths)[]) {
      const ctx = await context(browser, screen.audience, width);
      const page = await ctx.newPage();
      for (const theme of themes) {
        await ctx.addCookies([{ name: 'courses-theme', value: theme, domain: host, path: '/' }]);
        await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
        await page.goto(path);
        await page.waitForLoadState('load');
        await hydrated(page).catch(() => undefined);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => undefined);
        await capture(page, `${dir}/${theme}-${width}.png`);
      }
      await ctx.close();
    }
  });
}

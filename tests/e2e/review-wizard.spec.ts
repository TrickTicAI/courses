/**
 * Screenshots of the setup wizard for an owner design review, on a fresh, unclaimed school: the
 * claim page, then every step, in both themes at desktop and phone width. It claims the school
 * but never finishes setup. Opt-in only, on its own installation:
 *
 *   E2E_ARGS='--project review-wizard' tests/e2e/run.sh
 */
import { mkdirSync } from 'node:fs';
import { expect, test, type Browser } from '@playwright/test';
import { hydrated, locale, texts } from './lib/journey';
import { capture } from './lib/review';

const output = (process.env.E2E_OUTPUT ?? 'test-results/e2e') + '/review/setup';
const session = (process.env.E2E_OUTPUT ?? 'test-results/e2e') + '/session-wizard.json';
const widths = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
} as const;
const themes = ['light', 'dark'] as const;
const steps = ['school', 'region', 'signup', 'email', 'payments', 'google', 'finish'];

test.describe.configure({ timeout: 300_000 });

async function shoot(browser: Browser, name: string, path: string, signedIn: boolean) {
  const host = new URL(test.info().project.use.baseURL!).hostname;
  for (const width of Object.keys(widths) as (keyof typeof widths)[]) {
    const ctx = await browser.newContext({ locale, ...widths[width], storageState: signedIn ? session : undefined });
    const page = await ctx.newPage();
    for (const theme of themes) {
      await ctx.addCookies([{ name: 'courses-theme', value: theme, domain: host, path: '/' }]);
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      await page.goto(path);
      await hydrated(page);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => undefined);
      await capture(page, `${output}/${name}-${theme}-${width}.png`);
    }
    await ctx.close();
  }
}

test('the setup wizard, every step', async ({ browser }) => {
  mkdirSync(output, { recursive: true });
  const base = '/' + locale + '/setup';
  await shoot(browser, '0-claim', base, false);

  const s = texts.setup;
  const ctx = await browser.newContext({ locale });
  const page = await ctx.newPage();
  await page.goto(base);
  await hydrated(page);
  await page.getByLabel(s.claim.code, { exact: true }).fill(process.env.SETUP_CODE!);
  await page.getByLabel(s.claim.name).fill(locale === 'he' ? 'דנה כהן' : 'Dana Cohen');
  await page.getByLabel(s.claim.email).fill('owner-review@example.test');
  await page.getByLabel(s.claim.password, { exact: true }).fill('review-Owner-pass-2026');
  await page.getByRole('button', { name: s.claim.submit }).click();
  await expect(page.getByRole('heading', { level: 1, name: s.steps.school.heading })).toBeVisible();
  await page.getByLabel(texts.settings.branding.name, { exact: true }).fill(locale === 'he' ? 'בית הספר של דנה' : "Dana's School");
  await page.getByRole('button', { name: s.saveContinue }).click();
  await expect(page.getByRole('heading', { level: 1, name: s.steps.region.heading })).toBeVisible();
  await ctx.storageState({ path: session });
  await ctx.close();

  for (const [index, step] of steps.entries()) await shoot(browser, `${index + 1}-${step}`, `${base}?step=${step}`, true);
});

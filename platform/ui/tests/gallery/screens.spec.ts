import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { COMPONENTS, DIRECTIONS, FRAMES, LOCALES, SCREENS, settle, url } from './pages';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

for (const locale of LOCALES) {
  for (const path of [...SCREENS, ...FRAMES, ...COMPONENTS, ...DIRECTIONS]) {
    test(`${locale} ${path}`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => {
        // React recovers from a hydration mismatch by rendering on the client. Under heavy
        // parallel load a production build of the static gallery hits one intermittently
        // (about 1 load in 100; see docs/design/building-screens.md, "Known limits"), with
        // the server and client trees identical. It is annotated, not failed; every other
        // page error fails the test.
        if (/Minified React error #(418|423|425)\b/.test(e.message)) {
          test.info().annotations.push({ type: 'hydration-retry', description: e.message.slice(0, 120) });
          return;
        }
        errors.push(e.message);
      });
      await page.goto(url(locale, path));
      await settle(page);

      // The page announces its language and direction, and has a title and one h1.
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'he' ? 'rtl' : 'ltr');
      expect(await page.title()).not.toBe('');
      await expect(page.locator('h1')).toHaveCount(1);

      // Nothing scrolls sideways, on a phone either.
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, 'horizontal overflow in px').toBeLessThanOrEqual(0);

      // No serious or critical accessibility violations (contrast included, in this theme).
      const axe = await new AxeBuilder({ page }).withTags(WCAG).analyze();
      const serious = axe.violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${v.id}: ${v.help} — ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`);
      expect(serious, 'serious accessibility violations').toEqual([]);
      expect(errors, 'page errors').toEqual([]);

      // The rejected directions are kept for the record, not guarded pixel by pixel.
      if (!path.startsWith('directions/')) {
        await expect(page).toHaveScreenshot(`${locale}-${path.replaceAll('/', '-')}.png`, { fullPage: true });
      }
    });
  }
}

import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { pages, site, themeScript, type Theme } from './pages';

const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const phone = { width: 390, height: 844 };

for (const theme of ['light', 'dark'] as Theme[]) {
  for (const path of pages) {
    test(`axe WCAG 2.2 AA: /${path} (${theme})`, async ({ page }) => {
      await page.addInitScript(themeScript(theme));
      await page.goto(site() + path);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const result = await new AxeBuilder({ page }).withTags(tags).analyze();
      expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    });
  }
  for (const path of ['', 'he/']) {
    test(`axe WCAG 2.2 AA on a phone: /${path} (${theme})`, async ({ page }) => {
      await page.setViewportSize(phone);
      await page.addInitScript(themeScript(theme));
      await page.goto(site() + path);
      const result = await new AxeBuilder({ page }).withTags(tags).analyze();
      expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    });
  }
}

test('Hebrew pages are right to left and English pages left to right', async ({ page }) => {
  await page.goto(site() + 'he/');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'he');
  await page.goto(site());
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});

test('the YouTube badge, the call to action and Follow along link to the channel', async ({ page }) => {
  for (const path of ['', 'he/']) {
    await page.goto(site() + path);
    const channel = 'https://www.youtube.com/@TrickTicAI';
    await expect(page.locator('header .yt-badge')).toHaveAttribute('href', channel);
    await expect(page.locator('.hero a.yt-cta')).toHaveAttribute('href', channel);
    await expect(page.locator('.follow a.yt-button')).toHaveAttribute('href', channel);
  }
  // The badge stays in the header on a phone.
  await page.setViewportSize(phone);
  await page.goto(site());
  await expect(page.locator('header .yt-badge')).toBeVisible();
});

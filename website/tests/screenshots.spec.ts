import { mkdirSync } from 'node:fs';
import { test } from '@playwright/test';
import { site, themeScript } from './pages';

// Saves home page pictures for reports when SITE_SCREENSHOTS_DIR is set; skipped in checks.
const dir = process.env.SITE_SCREENSHOTS_DIR;
const sizes = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };

for (const [lang, path] of [['en', ''], ['he', 'he/']] as const) {
  for (const [device, viewport] of Object.entries(sizes)) {
    test(`home ${lang} ${device}`, async ({ page }) => {
      test.skip(!dir, 'set SITE_SCREENSHOTS_DIR to save screenshots');
      mkdirSync(dir!, { recursive: true });
      await page.setViewportSize(viewport);
      await page.addInitScript(themeScript('light'));
      await page.goto(site() + path);
      // Load lazy pictures before the full-page capture.
      await page.evaluate(async () => {
        for (const img of Array.from(document.images)) img.loading = 'eager';
        await Promise.all(Array.from(document.images).map((img) => img.decode().catch(() => undefined)));
      });
      await page.screenshot({ path: `${dir}/home-${lang}-${device}.png`, fullPage: true });
      await page.screenshot({ path: `${dir}/home-${lang}-${device}-top.png` });
    });
  }
}

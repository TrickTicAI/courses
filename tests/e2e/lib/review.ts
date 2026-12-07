import type { Page } from '@playwright/test';

/**
 * A whole-page picture as a person scrolling would see it. A full-page capture draws fixed
 * backgrounds, sticky sidebars and the phone tab bar only where the first screen ends, so the
 * window is made as tall as the page instead, then put back.
 */
export async function capture(page: Page, path: string) {
  const size = page.viewportSize()!;
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  if (height > size.height) {
    await page.setViewportSize({ width: size.width, height: Math.min(height, 8000) });
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  }
  await page.screenshot({ path, animations: 'disabled' });
  await page.setViewportSize(size);
}

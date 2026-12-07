import type { Page } from '@playwright/test';

export const LOCALES = ['en', 'he'] as const;

/** The example screens and the screen frame: screenshot-tested full page. */
export const SCREENS = ['screens/home', 'screens/course', 'screens/lesson', 'screens/admin-courses', 'screens/admin-course-edit'];
export const FRAMES = ['frames/public', 'frames/learner', 'frames/admin', 'frames/wizard', 'frames/sign-in', 'frames/error', 'frames/not-found'];
/** Every component, by group: accessibility-checked and screenshot-tested. */
export const COMPONENTS = ['actions', 'forms', 'overlays', 'feedback', 'navigation', 'data', 'content', 'brand', 'surfaces'].map((g) => `components/${g}`);
/** The rejected visual directions, kept for the record (docs/design/direction.md). */
export const DIRECTIONS = ['directions/editorial/home', 'directions/clay/home'];

export const url = (locale: string, path: string) => `${process.env.GALLERY_URL}/${locale}/${path}/`;

/** Wait until fonts and pictures have loaded, so screenshots are stable. */
export async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.locator('html[data-hydrated=true]').waitFor({ state: 'attached' });
  await page.waitForFunction(() => document.readyState === 'complete');
  await page.evaluate(async () => {
    // fonts.ready only covers faces already requested. A Hebrew page measures `ch` (as in
    // max-w-prose) with the Latin subset's "0", which may not be requested yet; under load
    // that left a borderline line wrapping in some runs. Load every declared face first.
    await Promise.all([...document.fonts].map((face) => face.load().catch(() => undefined)));
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map((img) => (img.complete ? null : new Promise((ok) => img.addEventListener('load', ok, { once: true })))),
    );
  });
}

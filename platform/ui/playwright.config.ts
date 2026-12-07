import { defineConfig, devices } from '@playwright/test';

/**
 * Gallery browser tests: screenshots, automated accessibility checks and
 * keyboard behaviour, in English and Hebrew, light and dark, desktop and phone.
 * Run them in the pinned Playwright image (scripts/gallery-tests.sh) so
 * screenshots match across machines.
 */
const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const phone = { ...devices['iPhone 13'], browserName: 'chromium' as const, deviceScaleFactor: 1, defaultBrowserType: 'chromium' as const };

export default defineConfig({
  testDir: 'tests/gallery',
  globalSetup: './tests/gallery/global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 4 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'test-results/report' }]] : [['list']],
  outputDir: 'test-results/output',
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.002, threshold: 0.2, animations: 'disabled', caret: 'hide', scale: 'css' },
  },
  use: {
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    locale: 'en-US',
    timezoneId: 'UTC',
  },
  projects: [
    { name: 'desktop-light', use: { ...desktop, colorScheme: 'light' } },
    { name: 'desktop-dark', grepInvert: /@theme-independent/, use: { ...desktop, colorScheme: 'dark' } },
    { name: 'phone-light', testIgnore: '**/keyboard.spec.ts', use: { ...phone, colorScheme: 'light' } },
    { name: 'phone-dark', testIgnore: '**/keyboard.spec.ts', use: { ...phone, colorScheme: 'dark' } },
  ],
});

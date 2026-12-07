import { defineConfig, devices } from '@playwright/test';

/**
 * Runs inside the container tests/e2e/run.sh starts, against one fresh installation per
 * language. The journey populates the school; the other suites read what it left behind.
 */
const output = process.env.E2E_OUTPUT ?? 'test-results/e2e';
export default defineConfig({
  testDir: '.',
  globalSetup: './lib/forward.ts',
  outputDir: output + '/artifacts',
  reporter: process.env.CI ? [['list'], ['junit']] : 'list',
  // The journey runs alone; the keyboard and accessibility suites then share three browsers.
  workers: 3,
  fullyParallel: false,
  use: {
    baseURL: new URL(process.env.E2E_SETUP_URL ?? 'http://127.0.0.1:3000/').origin,
    ...devices['Desktop Chrome'],
    locale: process.env.E2E_LOCALE ?? 'en',
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
  },
  expect: { timeout: 15_000 },
  projects: [
    { name: 'journey', testMatch: 'journey.spec.ts' },
    { name: 'keyboard', testMatch: 'keyboard.spec.ts', dependencies: ['journey'] },
    { name: 'accessibility', testMatch: 'accessibility.spec.ts', dependencies: ['journey'], fullyParallel: true },
    // run.sh starts this one on its own after the others, so it measures an otherwise idle school.
    { name: 'load-time', testMatch: 'load-time.spec.ts', dependencies: ['journey'] },
    // Screenshots for an owner design review, run only on request (see review.spec.ts).
    { name: 'review', testMatch: 'review.spec.ts', dependencies: ['journey'], fullyParallel: true },
    { name: 'review-wizard', testMatch: 'review-wizard.spec.ts' },
  ],
});

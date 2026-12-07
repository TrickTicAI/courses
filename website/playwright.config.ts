import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  globalSetup: './tests/global-setup.ts',
  outputDir: 'test-results',
  reporter: [['list']],
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  // Generous: these tests assert on accessibility and bytes, never on time.
  timeout: 60_000,
  use: { ...devices['Desktop Chrome'], browserName: 'chromium' },
});

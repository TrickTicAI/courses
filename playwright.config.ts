import { defineConfig } from '@playwright/test';
export default defineConfig({
  globalSetup: './tests/e2e/lib/forward.ts',
  testDir: './tests/browser',
  use: { baseURL: process.env.APP_URL },
  reporter: 'list',
  workers: 1,
});

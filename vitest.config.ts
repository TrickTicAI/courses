import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['{platform,modules,tests}/**/*.unit.test.ts'] } },
      {
        test: {
          name: 'integration',
          include: ['{platform,modules,tests}/**/*.integration.test.ts'],
          setupFiles: ['./platform/testing/database.ts'],
          // Integration files share one PostgreSQL on a busy host, so vitest's 5s/10s
          // defaults turn host load into failures (main run 46769095979). Assertions,
          // not wall-clock limits, decide these tests.
          testTimeout: 60_000,
          hookTimeout: 60_000,
          globalSetup: ['./platform/testing/template.ts'],
        },
      },
    ],
  },
});

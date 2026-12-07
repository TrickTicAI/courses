import { defineConfig } from 'drizzle-kit';
export default defineConfig({
  dialect: 'postgresql',
  schema: ['./platform/db/schema.ts', './modules/*/db/schema.ts'],
  out: './drizzle',
});

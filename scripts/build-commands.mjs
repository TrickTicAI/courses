import { build } from 'esbuild';
import { cp, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { nodeFileTrace } = require('next/dist/compiled/@vercel/nft');
await build({
  entryPoints: { 'move-storage': 'modules/storage/server/move-command.ts', migrate: 'platform/db/migrate-command.ts', worker: 'platform/jobs/worker.ts', health: 'modules/system/server/command.ts' },
  outdir: 'dist',
  platform: 'node',
  target: 'node26',
  format: 'esm',
  outExtension: { '.js': '.mjs' },
  bundle: true,
  external: ['pg', 'pg-boss', 'nodemailer'],
});
// Add worker-only dependencies to the same traced tree as the Next server.
const { fileList } = await nodeFileTrace(['dist/migrate.mjs', 'dist/worker.mjs', 'dist/move-storage.mjs', 'dist/health.mjs'], {
  base: process.cwd(),
});
const destination = 'apps/web/.next/standalone';
for (const file of fileList) {
  const target = path.join(destination, file);
  await mkdir(path.dirname(target), { recursive: true });
  await cp(file, target, { verbatimSymlinks: true, force: true });
}

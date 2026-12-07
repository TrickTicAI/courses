import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
// @ts-expect-error: plain ESM helper
import { startServer } from './serve.mjs';

/** Serves the exported gallery on an ephemeral port for every worker. */
export default async function globalSetup() {
  const root = fileURLToPath(new URL('../../gallery/out', import.meta.url));
  if (!existsSync(root)) throw new Error('gallery/out is missing: run `pnpm build:gallery` first');
  const server = await startServer(root);
  process.env.GALLERY_URL = `http://127.0.0.1:${server.address().port}`;
  return () => new Promise<void>((done) => server.close(() => done()));
}

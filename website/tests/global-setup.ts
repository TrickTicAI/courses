import { serve } from '../scripts/serve.mjs';

// Start the static server once; tests read its address from SITE_TEST_URL.
export default async function globalSetup() {
  const server = await serve();
  process.env.SITE_TEST_URL = server.url;
  return server.close;
}

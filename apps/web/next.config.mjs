import createNextIntlPlugin from 'next-intl/plugin';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url));
export default createNextIntlPlugin('./i18n/request.ts')({
  output: 'standalone',
  outputFileTracingRoot: root,
  turbopack: { root: path.resolve(root) },
  poweredByHeader: false,
  transpilePackages: ['@platform/ui'],
  // Import each @platform/ui component from its own file: through the barrel every page would
  // ship every client component of the design system (see docs/performance/load-time.md).
  experimental: { optimizePackageImports: ['@platform/ui'] },
  serverExternalPackages: ['pg', 'pg-boss', 'nodemailer'],
});

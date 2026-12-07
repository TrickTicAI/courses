/**
 * Response headers that harden every page and API response. Pure: the API's
 * root middleware and the page proxy (apps/web/proxy.ts) both apply them.
 *
 * Pages keep scripts and styles unrestricted for now: the root layout runs an
 * inline theme script and Next.js inlines its own; a script-src policy needs
 * per-request nonces first. The policy below still forbids framing (clickjacking),
 * plugins, <base> hijacking and form posts to other origins.
 */
const shared = (appUrl: string | undefined): Record<string, string> => ({
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  ...(URL.parse(appUrl ?? '')?.protocol === 'https:'
    ? { 'Strict-Transport-Security': 'max-age=31536000' }
    : {}),
});

export function pageSecurityHeaders(appUrl: string | undefined): Record<string, string> {
  return {
    ...shared(appUrl),
    'Content-Security-Policy':
      "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  };
}

/** JSON, files and redirects: nothing in an API response may load or frame anything. */
export function apiSecurityHeaders(appUrl: string | undefined): Record<string, string> {
  return {
    ...shared(appUrl),
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  };
}

/** Sets each header the response does not already carry (a route's own policy wins). */
export function applyMissing(target: Headers, values: Record<string, string>) {
  for (const [name, value] of Object.entries(values))
    if (!target.has(name)) target.set(name, value);
}

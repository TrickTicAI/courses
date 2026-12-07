import { NextResponse, type NextRequest } from 'next/server';
import { schemaReady } from '@/platform/db/migrations';
import { isLocale } from '@/platform/i18n/locales';
import { getSetting } from '@/platform/settings';
import { applyMissing, pageSecurityHeaders } from '@/platform/http/security';
export async function proxy(request: NextRequest) {
  const requestId = crypto.randomUUID();
  let response: NextResponse;
  // A signed-in administrator needs this read-only page to diagnose a pending migration.
  // AdminFrame and the page itself still enforce the session and role.
  const diagnostics = request.method === 'GET' && /^\/(en|he)\/admin\/system\/?$/.test(request.nextUrl.pathname);
  if (!diagnostics && !(await schemaReady())) {
    response = NextResponse.json(
      { error: { code: 'schema_unavailable', requestId } },
      { status: 503 },
    );
  } else if (request.nextUrl.pathname === '/') {
    response = NextResponse.redirect(new URL('/' + (await getSetting('site.locale')), request.url));
  } else if (await disabledLanguage(request.nextUrl.pathname)) {
    // The owner turned this interface language off: show the same page in the default one.
    const url = request.nextUrl.clone();
    url.pathname = '/' + (await getSetting('site.locale')) + url.pathname.replace(/^\/[^/]+/, '');
    response = NextResponse.redirect(url);
  } else {
    response = NextResponse.next();
  }
  if (response.status !== 503 && await getSetting('search-visibility.hidden'))
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  response.headers.set('x-request-id', requestId);
  applyMissing(response.headers, pageSecurityHeaders(process.env.APP_URL));
  console.info(
    JSON.stringify({ requestId, method: request.method, path: request.nextUrl.pathname }),
  );
  return response;
}
async function disabledLanguage(path: string) {
  const code = path.split('/')[1];
  return isLocale(code) && !(await getSetting('settings.languages')).includes(code);
}
export const config = { matcher: ['/((?!api/|_next/|favicon.ico).*)'] };

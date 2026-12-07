import { NextResponse } from 'next/server';

function localPath(value: FormDataEntryValue | null): value is string {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !/[\\\p{Cc}]/u.test(value);
}

/** A native form keeps theme switching available on the cached public pages. */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  if (!form) return new Response(null, { status: 400 });
  const theme = form.get('theme');
  if (theme !== 'dark' && theme !== 'light' && theme !== 'system') return new Response(null, { status: 400 });

  const path = form.get('next');
  const target = new URL(localPath(path) ? path : '/', request.url);
  // Keep the current query (course search or sign-in destination) on a full page reload.
  const referrer = URL.parse(request.headers.get('referer') ?? '');
  if (referrer && referrer.origin === request.headers.get('origin') && referrer.pathname === target.pathname)
    target.search = referrer.search;
  const location = target.pathname + target.search + target.hash;
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: localPath(location) ? location : '/', 'Cache-Control': 'no-store' },
  });
  response.cookies.set('courses-theme', theme, { path: '/', maxAge: 31536000, sameSite: 'lax' });
  return response;
}

import { beforeAll, expect, it } from 'vitest';
import { apiSecurityHeaders, applyMissing, pageSecurityHeaders } from './security';

beforeAll(() => {
  process.env.DATABASE_URL ??= 'postgres://unit@127.0.0.1:1/unit';
  process.env.APP_URL ??= 'http://localhost';
  process.env.SECRET_KEY ??= 'unit-test-secret-key-0123456789abcdef';
});

it('forbids framing and sniffing on pages, and sends HSTS only over HTTPS', () => {
  const page = pageSecurityHeaders('https://school.example');
  expect(page['X-Frame-Options']).toBe('DENY');
  expect(page['X-Content-Type-Options']).toBe('nosniff');
  expect(page['Content-Security-Policy']).toContain("frame-ancestors 'none'");
  expect(page['Strict-Transport-Security']).toBe('max-age=31536000');
  expect(pageSecurityHeaders('http://localhost:3000')['Strict-Transport-Security']).toBeUndefined();
  expect(pageSecurityHeaders(undefined)['Strict-Transport-Security']).toBeUndefined();
  expect(apiSecurityHeaders('http://x')['Content-Security-Policy']).toBe(
    "default-src 'none'; frame-ancestors 'none'",
  );
});

it('keeps a route’s own policy', () => {
  const headers = new Headers({ 'Content-Security-Policy': "default-src 'none'; sandbox" });
  applyMissing(headers, apiSecurityHeaders('http://x'));
  expect(headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
  expect(headers.get('x-frame-options')).toBe('DENY');
});

it('adds the headers to API responses and refuses oversized bodies before reading them', async () => {
  const { apiApp } = await import('./app');
  const live = await apiApp.request('http://localhost/api/health/live');
  expect(live.status).toBe(200);
  expect(live.headers.get('x-content-type-options')).toBe('nosniff');
  expect(live.headers.get('x-frame-options')).toBe('DENY');
  expect(live.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
  const big = await apiApp.request('http://localhost/api/accounts/register', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'content-length': String(1024 * 1024 + 1),
      origin: 'http://localhost',
    },
    body: 'x'.repeat(1024 * 1024 + 1),
  });
  expect(big.status).toBe(413);
  expect((await big.json()).error.code).toBe('payload_too_large');
  expect(big.headers.get('x-content-type-options')).toBe('nosniff');
}, 60_000);

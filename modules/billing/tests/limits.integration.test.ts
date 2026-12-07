import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { apiApp } from '../../../platform/http/app';

// A frozen clock keeps every request inside one limiter window, however slow the host.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-06-01T12:00:00Z'));
});
afterAll(() => vi.useRealTimers());
const send = (path: string, peer: string, body?: unknown) =>
  apiApp.request('http://localhost/api/billing/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { origin: 'http://localhost', 'content-type': 'application/json', 'x-courses-peer': peer },
    body: body ? JSON.stringify(body) : undefined,
  });

it('throttles coupon previews per client address, leaving plain offers alone', async () => {
  const course = crypto.randomUUID();
  for (let i = 0; i < 30; i++)
    expect((await send('courses/' + course + '/offer?coupon=GUESS' + i, '192.0.2.40')).status).toBe(404);
  const limited = await send('courses/' + course + '/offer?coupon=GUESS', '192.0.2.40');
  expect(limited.status).toBe(429);
  expect((await limited.json()).error.code).toBe('rate_limited');
  expect((await send('courses/' + course + '/offer', '192.0.2.40')).status).toBe(404);
  expect((await send('courses/' + course + '/offer?coupon=GUESS', '192.0.2.41')).status).toBe(404);
});

it('throttles checkout starts per client address', async () => {
  const start = (peer: string) =>
    send('checkout', peer, {
      courseId: crypto.randomUUID(),
      requestKey: crypto.randomUUID(),
      locale: 'en',
    });
  for (let i = 0; i < 60; i++) expect((await start('192.0.2.42')).status).toBe(401);
  expect((await start('192.0.2.42')).status).toBe(429);
  expect((await start('192.0.2.43')).status).toBe(401);
});

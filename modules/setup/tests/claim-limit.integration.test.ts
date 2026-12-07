import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { apiApp } from '../../../platform/http/app';

// A frozen clock keeps every request inside one limiter window, however slow the host.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-06-01T12:00:00Z'));
});
afterAll(() => vi.useRealTimers());
it('throttles setup-code guesses per client address', async () => {
  process.env.SETUP_CODE = crypto.randomUUID();
  const guess = (peer: string) =>
    apiApp.request('http://localhost/api/setup/claim', {
      method: 'POST',
      headers: { origin: 'http://localhost', 'content-type': 'application/json', 'x-courses-peer': peer },
      body: JSON.stringify({
        code: 'wrong',
        email: 'owner@example.test',
        name: 'Owner',
        password: crypto.randomUUID(),
      }),
    });
  for (let i = 0; i < 10; i++) expect((await guess('192.0.2.30')).status).toBe(403);
  const limited = await guess('192.0.2.30');
  expect(limited.status).toBe(429);
  expect((await limited.json()).error.code).toBe('rate_limited');
  expect((await guess('192.0.2.31')).status).toBe(403);
});

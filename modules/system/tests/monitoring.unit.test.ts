import { expect, it, vi } from 'vitest';
import { metricsAuthorized, recordServerError } from '../../../platform/http/monitoring';

vi.mock('../../../platform/settings', () => ({ setSetting: vi.fn(async () => undefined) }));
it('only reports to an explicitly configured Sentry inbox, sending a fixed message and request identifier', async () => {
  const requestId = crypto.randomUUID();
  const send = vi.fn(async () => new Response(null, { status: 200 }));
  vi.stubGlobal('fetch', send);
  try {
    vi.stubEnv('COURSES_METRICS_TOKEN', '');
    expect(metricsAuthorized('Bearer ')).toBe(false);
    vi.stubEnv('COURSES_SENTRY_DSN', '');
    await recordServerError(requestId);
    expect(send).not.toHaveBeenCalled();
    vi.stubEnv('COURSES_SENTRY_DSN', 'https://publickey@errors.example.invalid/test/42');
    await recordServerError(requestId);
    expect(send).toHaveBeenCalledWith(
      'https://errors.example.invalid/test/api/42/envelope/',
      expect.objectContaining({
        method: 'POST',
        redirect: 'error',
        body: expect.stringContaining(requestId),
      }),
    );
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

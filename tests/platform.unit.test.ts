import { rawWebhookBody } from '../platform/http/webhooks';
import { expect, it } from 'vitest';
import { clientAddress, isProxyEntry, trustedProxiesFromEnvironment } from '../platform/auth/client-address';
import { renderEmail } from '../platform/email';
it('uses the socket peer and walks only trusted proxy hops', () => {
  const headers = new Headers({
    'x-courses-peer': '::ffff:192.0.2.10',
    'x-forwarded-for': '203.0.113.3, 192.0.2.2',
  });
  expect(clientAddress(headers, [])).toBe('192.0.2.10');
  expect(clientAddress(headers, ['192.0.2.10'])).toBe('192.0.2.2');
});
it('trusts proxy ranges, such as the installer HTTPS proxy on a private network', () => {
  const headers = new Headers({
    'x-courses-peer': '172.18.0.5',
    'x-forwarded-for': '198.51.100.7, 203.0.113.3',
  });
  const ranges = trustedProxiesFromEnvironment(' 10.0.0.0/8,172.16.0.0/12 , nonsense, 300.1.1.1/8');
  expect(ranges).toEqual(['10.0.0.0/8', '172.16.0.0/12']);
  // The proxy is trusted; the visitor it names is not, so a forged earlier hop is ignored.
  expect(clientAddress(headers, ranges)).toBe('203.0.113.3');
  expect(clientAddress(headers, [])).toBe('172.18.0.5');
  expect(isProxyEntry('fc00::/7')).toBe(true);
  expect(isProxyEntry('10.0.0.0/33')).toBe(false);
  expect(isProxyEntry('10.0.0.0/8/1')).toBe(false);
});
it('renders localized RTL multipart content with escaped URLs', () => {
  const email = renderEmail({
    locale: 'he',
    template: 'verify',
    to: 'learner@example.test',
    url: 'https://example.test/?a=1&b=2',
  });
  expect(email.html).toContain('dir="rtl"');
  expect(email.html).toContain('&amp;');
  expect(email.text).toContain('a=1&b=2');
});
it('keeps webhook bytes verbatim and enforces the input limit', async () => {
  const bytes = new Uint8Array([255, 0, 10, 32]);
  const request = () => new Request('http://localhost', { method: 'POST', body: bytes });
  expect([...(await rawWebhookBody(request()))]).toEqual([...bytes]);
  await expect(rawWebhookBody(request(), 3)).rejects.toThrow('too large');
});

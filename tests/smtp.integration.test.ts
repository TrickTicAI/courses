import { expect, it } from 'vitest';
import { SMTPServer } from 'smtp-server';
import { generate } from 'selfsigned';
import { getCACertificates, setDefaultCACertificates } from 'node:tls';
import type { AddressInfo } from 'node:net';
import { sendEmail } from '../platform/email';
import { setSetting } from '../platform/settings';
it.each(['starttls', 'implicit'] as const)(
  'delivers multipart mail over %s to local capture',
  async (mode) => {
    const cert = await generate([{ name: 'commonName', value: 'localhost' }], {
      extensions: [
        {
          name: 'subjectAltName',
          altNames: [
            { type: 7, ip: '127.0.0.1' },
            { type: 2, value: 'localhost' },
          ],
        },
      ],
    });
    const previous = getCACertificates('default');
    let message = '',
      secure = false;
    const server = new SMTPServer({
      secure: mode === 'implicit',
      key: cert.private,
      cert: cert.cert,
      disabledCommands: ['AUTH'],
      onData(stream, session, done) {
        secure = session.secure;
        stream.on('data', (chunk) => {
          message += chunk.toString();
        });
        stream.on('end', () => done());
      },
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      setDefaultCACertificates([...previous, cert.cert]);
      await setSetting('email.smtp', {
        host: '127.0.0.1',
        port: (server.server.address() as AddressInfo).port,
        tls: mode,
        from: 'sender@example.test',
      });
      expect(
        await sendEmail({
          to: 'recipient@example.test',
          locale: 'he',
          template: 'verify',
          url: 'https://example.test/verify',
        }),
      ).toEqual({ status: 'sent' });
      expect(secure).toBe(true);
      expect(message).toContain('text/plain');
      expect(message).toContain('text/html');
    } finally {
      setDefaultCACertificates(previous);
      await new Promise<void>((resolve) => server.close(resolve));
    }
  },
);

import { it, expect } from 'vitest';
import { SMTPServer } from 'smtp-server';
import { generate } from 'selfsigned';
import { getCACertificates, setDefaultCACertificates } from 'node:tls';
import type { AddressInfo } from 'node:net';
import { apiApp } from '../../../platform/http/app';

it('tests the owner-configured SMTP transport with a real multipart message and reports rejected delivery', async () => {
  const cert = await generate([{ name: 'commonName', value: 'localhost' }], {
    extensions: [{ name: 'subjectAltName', altNames: [{ type: 7, ip: '127.0.0.1' }] }],
  });
  const previous = getCACertificates('default');
  const received: string[] = [];
  let reject = false;
  const smtp = new SMTPServer({
    secure: true,
    key: cert.private,
    cert: cert.cert,
    disabledCommands: ['AUTH'],
    onData(stream, _session, done) {
      let body = '';
      stream.on('data', (chunk) => (body += chunk.toString()));
      stream.on('end', () => {
        if (reject) return done(Error('Rejected by capture'));
        received.push(body);
        done();
      });
    },
  });
  await new Promise<void>((resolve) => smtp.listen(0, '127.0.0.1', resolve));
  let cookie = '';
  const request = (path: string, input: unknown, method = 'POST') =>
    apiApp.request('http://localhost/api/' + path, {
      method,
      headers: {
        origin: 'http://localhost',
        'content-type': 'application/json',
        'x-courses-peer': '192.0.2.10',
        cookie,
      },
      body: JSON.stringify(input),
    });
  try {
    setDefaultCACertificates([...previous, cert.cert]);
    const owner = {
      name: 'Mail admin',
      email: 'owner@example.test',
      password: crypto.randomUUID(),
    };
    process.env.SETUP_CODE = crypto.randomUUID();
    delete process.env.SETUP_OWNER_EMAIL;
    expect((await request('setup/claim', { ...owner, code: process.env.SETUP_CODE })).status).toBe(
      201,
    );
    const auth = await request('accounts/sign-in', {
      email: owner.email,
      password: owner.password,
      locale: 'he',
    });
    expect(auth.status).toBe(200);
    cookie = auth.headers
      .getSetCookie()
      .map((v) => v.split(';')[0])
      .join('; ');
    expect(
      (
        await request(
          'admin/settings',
          {
            section: 'smtp',
            value: {
              host: '127.0.0.1',
              port: (smtp.server.address() as AddressInfo).port,
              tls: 'implicit',
              from: 'sender@example.test',
            },
          },
          'PATCH',
        )
      ).status,
    ).toBe(200);
    const send = () => request('admin/settings/test-email', { to: owner.email, locale: 'he' });
    expect(await (await send()).json()).toEqual({ status: 'sent' });
    expect(received).toHaveLength(1);
    expect(received[0]).toContain('text/plain');
    expect(received[0]).toContain('text/html');
    reject = true;
    const refused = await send();
    expect(refused.status).toBe(502);
    expect((await refused.json()).error.code).toBe('smtp_failed');
  } finally {
    setDefaultCACertificates(previous);
    await new Promise<void>((resolve) => smtp.close(resolve));
  }
});

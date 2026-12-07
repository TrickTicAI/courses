import { expect, it } from 'vitest';
import { SMTPServer } from 'smtp-server';
import { generate } from 'selfsigned';
import { getCACertificates, setDefaultCACertificates } from 'node:tls';
import type { AddressInfo } from 'node:net';
import { db } from '../../../platform/db';
import { getBoss } from '../../../platform/jobs';
import { setSetting } from '../../../platform/settings';
import { billingMail } from '../db/schema';
import { jobs } from '../jobs';
import { queueMail } from '../server/mail';

it('delivers the queued Hebrew receipt through local TLS SMTP exactly once on ordinary job replay', async () => {
  const cert = await generate([{ name: 'commonName', value: 'localhost' }], {
    extensions: [{ name: 'subjectAltName', altNames: [{ type: 7, ip: '127.0.0.1' }] }],
  });
  const previous = getCACertificates('default'),
    captured: string[] = [];
  const smtp = new SMTPServer({
    secure: true,
    key: cert.private,
    cert: cert.cert,
    disabledCommands: ['AUTH'],
    onData(stream, _session, done) {
      const chunks: Buffer[] = [];
      stream.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      stream.on('end', () => {
        captured.push(Buffer.concat(chunks).toString());
        done();
      });
    },
  });
  await new Promise<void>((resolve) => smtp.listen(0, '127.0.0.1', resolve));
  try {
    setDefaultCACertificates([...previous, cert.cert]);
    await setSetting('email.smtp', {
      host: '127.0.0.1',
      port: (smtp.server.address() as AddressInfo).port,
      tls: 'implicit',
      from: 'school@example.test',
    });
    const boss = await getBoss();
    await boss.createQueue('billing.email');
    const message = {
      template: 'receipt',
      to: 'learner@example.test',
      locale: 'he',
      title: 'קורס',
      amountMinor: 1999,
      currency: 'ILS',
    } as const;
    await db().transaction((tx) => queueMail(tx, message, true));
    const [queued] = await boss.fetch('billing.email');
    const handler = jobs.find((j) => j.name === 'billing.email')!;
    const [row] = await db().select().from(billingMail);
    expect(row.payload).not.toContain(message.to);
    await handler.run(queued.data);
    await handler.run(queued.data);
    expect(captured).toHaveLength(1);
    expect(captured[0]).toContain('text/plain');
    expect(captured[0]).toContain('text/html');
    expect((await db().select().from(billingMail))[0]).toMatchObject({
      sentAt: expect.any(Date),
      payload: '',
    });
    await boss.complete('billing.email', queued.id);
  } finally {
    setDefaultCACertificates(previous);
    await new Promise<void>((resolve) => smtp.close(resolve));
  }
});

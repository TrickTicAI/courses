import { expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { getCACertificates, setDefaultCACertificates } from 'node:tls';
import type { AddressInfo } from 'node:net';
import { generate } from 'selfsigned';
import { SMTPServer } from 'smtp-server';
import { eq } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { getBoss } from '../../../platform/jobs';
import { setSetting } from '../../../platform/settings';
import { createCredentialUser } from '../../accounts';
import { kinds, setChoice } from '../../notifications';
import { notifications } from '../db/schema';
import { jobs } from '../jobs';
import { notify } from '../server/notices';
import { renderNotificationEmail } from '../emails/notification';
import en from '../messages/en.json';
import he from '../messages/he.json';

it('delivers each teaching notice once to local mail capture in the recipient’s language and respects opt-outs', async () => {
  const certificate = await generate([{ name: 'commonName', value: 'localhost' }], {
    extensions: [{ name: 'subjectAltName', altNames: [{ type: 7, ip: '127.0.0.1' }] }],
  });
  const trusted = getCACertificates('default'),
    messages: string[] = [];
  const smtp = new SMTPServer({
    secure: true,
    key: certificate.private,
    cert: certificate.cert,
    disabledCommands: ['AUTH'],
    onData(stream, _session, done) {
      const chunks: Buffer[] = [];
      stream.on('data', (chunk) => chunks.push(chunk));
      stream.on('end', () => {
        messages.push(Buffer.concat(chunks).toString());
        done();
      });
    },
  });
  await new Promise<void>((resolve) => smtp.listen(0, '127.0.0.1', resolve));
  try {
    setDefaultCACertificates([...trusted, certificate.cert]);
    await setSetting('email.smtp', {
      host: '127.0.0.1',
      port: (smtp.server.address() as AddressInfo).port,
      tls: 'implicit',
      from: 'school@example.test',
    });
    const handler = jobs.find((j) => j.name === 'courses.notification-email')!;
    await (await getBoss()).createQueue(handler.name);
    for (const locale of ['en', 'he'] as const) {
      const person = await db().transaction((tx) =>
        createCredentialUser(
          tx,
          { name: 'Learner', email: randomUUID() + '@example.test', password: randomUUID() },
          'learner',
          true,
          locale,
        ),
      );
      for (const type of kinds) {
        const key = randomUUID(),
          reference = randomUUID(),
          titles = { en: 'Clay workshop', he: 'סדנת חימר' };
        await db().transaction((tx) =>
          notify(tx, { type, key, reference, userId: person.id, titles, locale: 'en' }),
        );
        const [notice] = await db().select().from(notifications).where(eq(notifications.key, key));
        expect(notice.locale).toBe(locale);
        const email = renderNotificationEmail(person.email, type, titles, notice.locale);
        expect(email.subject).toBe({ en, he }[locale][type]);
        expect(email.html).toContain(locale === 'he' ? 'dir="rtl"' : 'dir="ltr"');
        await handler.run({ id: notice.id });
        await handler.run({ id: notice.id });
        expect(messages.at(-1)).toContain(person.email);
        await db().transaction(async (tx) => {
          await setChoice(tx, person.id, type, false);
          await notify(tx, {
            type,
            key: key + '-muted',
            reference,
            userId: person.id,
            titles,
            locale,
          });
        });
        expect(
          await db()
            .select()
            .from(notifications)
            .where(eq(notifications.key, key + '-muted')),
        ).toHaveLength(0);
      }
    }
    expect(messages).toHaveLength(6);
  } finally {
    setDefaultCACertificates(trusted);
    await new Promise<void>((resolve) => smtp.close(resolve));
  }
});

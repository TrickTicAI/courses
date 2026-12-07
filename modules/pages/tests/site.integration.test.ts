import { beforeAll, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { getCACertificates, setDefaultCACertificates } from 'node:tls';
import { generate } from 'selfsigned';
import { SMTPServer } from 'smtp-server';
import type { AddressInfo } from 'node:net';
import { apiApp } from '../../../platform/http/app';
import { db } from '../../../platform/db';
import { auditLog, courses, orders, user } from '../../../platform/db/schema';
import { getBoss } from '../../../platform/jobs';
import { moduleJobs } from '../../../platform/jobs/jobs.gen';
import { setSetting } from '../../../platform/settings';
import { sendEmail } from '../../../platform/email';
import { seal } from '../../../platform/settings/crypto';
import { pageLanguagesForPath, publishedPage } from '../server/service';

const password = crypto.randomUUID();
const headers = (cookie = '') => ({
  cookie,
  origin: 'http://localhost',
  'content-type': 'application/json',
  'x-courses-peer': '192.0.2.16',
});
function api(path: string, method = 'GET', body?: unknown, cookie = '') {
  return apiApp.request('http://localhost/api/' + path, {
    method,
    headers: headers(cookie),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
async function json(path: string, method = 'GET', body?: unknown, cookie = '') {
  const response = await api(path, method, body, cookie),
    data = await response.json();
  expect(response.ok, JSON.stringify(data)).toBe(true);
  return data;
}
async function person(name: string, role: 'owner' | 'learner') {
  const r = await api('auth/sign-up/email', 'POST', {
      name,
      password,
      email: name + '@example.test',
    }),
    data = await r.json();
  expect(r.ok, JSON.stringify(data)).toBe(true);
  await db().update(user).set({ role }).where(eq(user.id, data.user.id));
  return {
    id: String(data.user.id),
    cookie: r.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; '),
  };
}
let owner: Awaited<ReturnType<typeof person>>, learner: typeof owner;
beforeAll(async () => {
  owner = await person('owner', 'owner');
  learner = await person('reader', 'learner');
});
it('keeps drafts private, checks owner access and revisions, and publishes one language at a time', async () => {
  const path = 'admin/pages/draft',
    value = {
      slug: 'about',
      locale: 'he',
      revision: 0,
      publish: false,
      document: { title: 'עלינו', searchTitle: '', description: '', sections: [] },
    };
  expect((await api(path, 'PUT', value, learner.cookie)).status).toBe(403);
  await json(path, 'PUT', value, owner.cookie);
  expect(await publishedPage('about', 'he')).toBeNull();
  expect((await api(path, 'PUT', { ...value, publish: true }, owner.cookie)).status).toBe(409);
  await json(path, 'PUT', { ...value, revision: 1, publish: true }, owner.cookie);
  await json(
    path,
    'PUT',
    { ...value, revision: 2, document: { ...value.document, title: 'טיוטה חדשה' } },
    owner.cookie,
  );
  expect(await publishedPage('about', 'he')).toMatchObject({ title: 'עלינו' });
  expect(await publishedPage('about', 'en')).toBeNull();
  expect(await pageLanguagesForPath('/p/about', ['en', 'he'])).toEqual(['he']);
  expect(await pageLanguagesForPath('/courses', ['en', 'he'])).toEqual(['en', 'he']);
});
it('batches a scheduled message, applies a later opt-out, records results and delivers transactional mail', async () => {
  const cert = await generate([{ name: 'commonName', value: 'localhost' }], {
    extensions: [{ name: 'subjectAltName', altNames: [{ type: 7, ip: '127.0.0.1' }] }],
  });
  const previous = getCACertificates('default'),
    received: string[] = [];
  const server = new SMTPServer({
    secure: true,
    key: cert.private,
    cert: cert.cert,
    disabledCommands: ['AUTH'],
    onRcptTo(address, _s, cb) {
      cb(
        address.address === 'fail@example.test'
          ? Object.assign(Error('refused'), { responseCode: 550 })
          : undefined,
      );
    },
    onData(stream, session, cb) {
      stream.resume();
      stream.on('end', () => {
        received.push(session.envelope.rcptTo[0].address);
        cb();
      });
    },
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    setDefaultCACertificates([...previous, cert.cert]);
    await setSetting('email.smtp', {
      host: '127.0.0.1',
      port: (server.server.address() as AddressInfo).port,
      tls: 'implicit',
      from: 'school@example.test',
    });
    await db()
      .insert(user)
      .values(
        Array.from({ length: 25 }, (_, i) => ({
          id: crypto.randomUUID(),
          name: 'Member',
          email: i === 0 ? 'fail@example.test' : 'member' + i + '@example.test',
        })),
      );
    const boss = await getBoss();
    await boss.createQueue('broadcasts.batch');
    const message = {
      id: crypto.randomUUID(),
      audience: 'all',
      subject: 'Notice',
      body: 'Course news',
      locale: 'en',
      startsAt: new Date(Date.now() + 3600000).toISOString(),
      test: false,
    };
    await json('admin/broadcasts/send', 'POST', message, owner.cookie);
    await json('admin/broadcasts/send', 'POST', message, owner.cookie);
    const group = await json(
      'admin/broadcasts/groups',
      'PUT',
      { name: 'Book club', emails: ['member1@example.test'] },
      owner.cookie,
    );
    const targeted = { ...message, id: crypto.randomUUID(), audience: 'group:' + group.id };
    await json('admin/broadcasts/send', 'POST', targeted, owner.cookie);
    const grouped = await boss.findJobs<{ users: string[] }>('broadcasts.batch', {
      data: { id: targeted.id },
    });
    const [member] = await db().select().from(user).where(eq(user.email, 'member1@example.test'));
    expect(grouped.map((j) => j.data.users)).toEqual([[member.id]]);
    const queued = await boss.findJobs<{ id: string; users: string[] }>('broadcasts.batch', {
      data: { id: message.id },
    });
    expect(queued.map((j) => j.data.users.length).sort((a, b) => a - b)).toEqual([1, 25]);
    expect(await boss.fetch('broadcasts.batch')).toHaveLength(0);
    await json('broadcasts/unsubscribe', 'POST', {
      token: seal('broadcasts.unsubscribe', learner.id),
    });
    const handler = moduleJobs.find((j) => j.name === 'broadcasts.batch')!;
    for (const job of queued) {
      await handler.run(job.data);
      await handler.run(job.data);
    }
    expect(received).toHaveLength(24);
    expect(received).not.toContain('reader@example.test');
    const stats = await db().execute<{ status: string; n: number }>(
      sql`select status,count(*)::int as n from broadcasts_deliveries where campaign_id=${message.id} group by status`,
    );
    expect(Object.fromEntries(stats.rows.map((r) => [r.status, r.n]))).toEqual({
      sent: 24,
      failed: 1,
      skipped: 1,
    });
    await sendEmail({
      to: 'reader@example.test',
      template: 'reset',
      locale: 'en',
      url: 'https://example.test/reset',
    });
    expect(received.at(-1)).toBe('reader@example.test');
  } finally {
    await setSetting('email.smtp', null);
    setDefaultCACertificates(previous);
    await new Promise<void>((r) => server.close(r));
  }
});
it('exports personal data without sign-in secrets and erases personal details while retaining the paid order and audit', async () => {
  const [course] = await db()
    .insert(courses)
    .values({ slug: 'paid', title: 'Paid course' })
    .returning();
  const [order] = await db()
    .insert(orders)
    .values({
      courseId: course.id,
      userId: learner.id,
      email: 'reader@example.test',
      currency: 'USD',
      amountMinor: 1200,
      status: 'paid',
    })
    .returning();
  const boss = await getBoss();
  await boss.createQueue('accounts.email');
  const job = await boss.send('accounts.email', {
    sealed: seal('accounts.email', { to: 'reader@example.test' }),
  });
  const raw = await api('privacy/export', 'GET', undefined, learner.cookie);
  expect(raw.headers.get('content-disposition')).toContain('attachment');
  const exported = await raw.json();
  expect(exported.orders[0].id).toBe(order.id);
  expect(exported.profile.email).toBe('reader@example.test');
  expect(JSON.stringify(exported)).not.toContain('"token"');
  await json('privacy/deletion', 'POST', undefined, learner.cookie);
  expect(
    (await api('admin/privacy/users/' + owner.id, 'DELETE', undefined, owner.cookie)).status,
  ).toBe(409);
  await json('admin/privacy/users/' + learner.id, 'DELETE', undefined, owner.cookie);
  expect((await api('privacy/export', 'GET', undefined, learner.cookie)).status).toBe(401);
  expect(await boss.findJobs('accounts.email', { id: job! })).toHaveLength(0);
  const history = await db().execute<{ n: number }>(
    sql`select count(*)::int as n from broadcasts_deliveries where user_id is null and status='skipped'`,
  );
  expect(history.rows[0].n).toBe(1);
  const [retained] = await db().select().from(orders).where(eq(orders.id, order.id));
  expect(retained).toMatchObject({
    email: 'erased@redacted.invalid',
    userId: null,
    amountMinor: 1200,
    status: 'paid',
  });
  expect(
    (await db().select().from(auditLog).where(eq(auditLog.subject, learner.id))).map(
      (a) => a.action,
    ),
  ).toEqual(
    expect.arrayContaining(['privacy.export', 'privacy.request-deletion', 'privacy.delete']),
  );
});

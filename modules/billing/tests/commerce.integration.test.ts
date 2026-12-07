import { beforeAll, beforeEach, afterAll, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import { db, type Transaction } from '../../../platform/db';
import { user, courses, orders, settings } from '../../../platform/db/schema';
import { moduleJobs } from '../../../platform/jobs/jobs.gen';
import { unseal } from '../../../platform/settings/crypto';
import { messageSchema } from '../emails';
import { getBoss } from '../../../platform/jobs';
import { setSetting } from '../../../platform/settings';
import { billingPayments, billingMail, billingEvents } from '../db/schema';
import { apiApp } from '../../../platform/http/app';
import { getSetting } from '../../../platform/settings';
import { billingDocuments } from '../db/schema';
import { startGrowFixture, growFixtureKeys } from './grow-fixture';
import {
  invoiceEvent,
  signedObject,
  subscriptionEvent,
  fixtureKeys,
  signedEvent,
  startStripeFixture,
} from './stripe-fixture';
import { grantFixture } from './test-peers';
// The real accounts and courses modules are used whenever they are present in the checkout.
vi.mock('../server/peers', async (original) => {
  const actual = await original<typeof import('../server/peers')>();
  return {
    ...actual,
    courseAccess: existsSync('modules/courses/index.ts')
      ? actual.courseAccess
      : async () => grantFixture,
    buyerAccounts: existsSync('modules/accounts/index.ts')
      ? actual.buyerAccounts
      : async () => ({
          issueBuyerClaim: async (_tx: Transaction, id: string) => ({
            url: 'https://claim.example.test/' + id,
            code: id,
          }),
        }),
  };
});
let stripe: Awaited<ReturnType<typeof startStripeFixture>>,
  adminCookie: string,
  learnerCookie: string,
  learnerEmail: string;
const call = (path: string, method = 'GET', data?: unknown, cookie?: string) =>
  apiApp.request('http://localhost/api/' + path, {
    method,
    headers: {
      origin: 'http://localhost',
      'x-courses-peer': '192.0.2.77',
      'content-type': 'application/json',
      ...(cookie ? { cookie } : {}),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
async function signup(role: 'learner' | 'owner') {
  const email = randomUUID() + '@example.test';
  const res = await call('auth/sign-up/email', 'POST', {
    name: 'Fixture',
    password: randomUUID(),
    email,
  });
  expect(res.status).toBe(200);
  await db().update(user).set({ role }).where(eq(user.email, email));
  return {
    email,
    cookie: res.headers
      .getSetCookie()
      .map((v) => v.split(';')[0])
      .join('; '),
  };
}
async function product(amount = '39.95') {
  const [c] = await db()
    .insert(courses)
    .values({ title: 'Arts, "Paris"', slug: randomUUID(), status: 'published' })
    .returning();
  expect(
    (
      await call(
        'admin/billing/courses/' + c.id + '/price',
        'PUT',
        { amount, currency: 'ILS' },
        adminCookie,
      )
    ).status,
  ).toBe(200);
  return c.id;
}
function start(id: string, coupon?: string, key = randomUUID()) {
  return call(
    'billing/checkout',
    'POST',
    { courseId: id, coupon, requestKey: key, locale: 'he' },
    learnerCookie,
  );
}
function send(e: ReturnType<typeof signedEvent>) {
  return apiApp.request('http://localhost/api/billing/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'stripe-signature': e.signature },
    body: e.payload,
  });
}
async function detail(id: string) {
  return (await call('admin/orders/' + id, 'GET', undefined, adminCookie)).json();
}
beforeAll(async () => {
  stripe = await startStripeFixture();
  process.env.COURSES_TEST_STRIPE_ORIGIN = stripe.origin;
  if (!existsSync('modules/courses/index.ts'))
    await db().execute(
      sql`create table billing_fixture_grants(user_id text,course_id uuid, source text,expires_at timestamptz,primary key(user_id,course_id,source))`,
    );
  adminCookie = (await signup('owner')).cookie;
  const learner = await signup('learner');
  learnerEmail = learner.email;
  learnerCookie = learner.cookie;
  for (const name of ['platform.email', ...moduleJobs.map((job) => job.name)])
    await (await getBoss()).createQueue(name);
});
beforeEach(async () => {
  await setSetting('payments.stripe', fixtureKeys);
  await setSetting('email.smtp', {
    host: 'localhost',
    port: 1,
    from: 'sender@example.test',
    tls: 'starttls',
  });
});
afterAll(async () => {
  await stripe.close();
  delete process.env.COURSES_TEST_STRIPE_ORIGIN;
});
it('guards secret settings, checks Stripe through the SDK, and encrypts credentials', async () => {
  await setSetting('payments.stripe', null);
  const id = await product();
  expect((await (await call('billing/courses/' + id + '/offer')).json()).available).toBe(false);
  expect((await start(id)).status).toBe(503);
  expect(
    (await call('admin/billing/connection', 'PUT', { keys: fixtureKeys }, learnerCookie)).status,
  ).toBe(403);
  expect(
    (await call('admin/billing/connection', 'PUT', { keys: fixtureKeys }, adminCookie)).status,
  ).toBe(200);
  expect(
    await (await call('admin/billing/connection/check', 'POST', undefined, adminCookie)).json(),
  ).toEqual({ connected: true, testMode: true });
  const [raw] = await db().select().from(settings).where(eq(settings.key, 'payments.stripe'));
  expect(JSON.stringify(raw.value)).not.toContain(fixtureKeys.webhookSecret);
  const paths = (await (await call('openapi.json')).json()).paths;
  expect(paths['/api/billing/webhook']).toBeDefined();
  expect(paths['/api/admin/orders/export']).toBeDefined();
});
it('reserves the last coupon atomically, waits for signed settlement, fulfils once and refunds once', async () => {
  await setSetting('payments.stripe', fixtureKeys);
  await setSetting('email.smtp', {
    host: 'localhost',
    port: 1,
    from: 'sender@example.test',
    tls: 'starttls',
  });
  const id = await product(),
    coupon = 'LAST';
  expect(
    (
      await call(
        'admin/coupons',
        'POST',
        { kind: 'percent', code: coupon, percent: 25, maxUses: 1, courseId: id },
        adminCookie,
      )
    ).status,
  ).toBe(201);
  const key = randomUUID();
  const [a, b] = await Promise.all([start(id, coupon, key), start(id, coupon)]);
  expect([a.status, b.status].sort()).toEqual([200, 409]);
  const purchase = await (a.ok ? a : b).json(),
    s = stripe.sessions.get(purchase.orderId)!;
  expect(s.amount).toBe(2996);
  if (a.ok) expect(await (await start(id, coupon, key)).json()).toEqual(purchase);
  const readState = async () => (await detail(s.orderId)).status;
  const pending = signedEvent(s, 'checkout.session.completed', false);
  expect((await send({ ...pending, payload: pending.payload + ' ' })).status).toBe(400);
  expect((await send(pending)).status).toBe(200);
  expect(await readState()).toBe('pending');
  const [buyer] = await db().select().from(user).where(eq(user.email, learnerEmail));
  const peer = await (await import('../server/peers')).courseAccess();
  expect(await peer.hasCourseAccess(buyer.id, id)).toBe(false);
  const mailBefore = (await db().select().from(billingMail)).length;
  const paid = signedEvent(s, 'checkout.session.async_payment_succeeded');
  const responses = await Promise.all([
    send(paid),
    send(paid),
    send(signedEvent(s, 'checkout.session.completed')),
  ]);
  expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
  expect(await readState()).toBe('paid');
  expect(await peer.hasCourseAccess(buyer.id, id)).toBe(true);
  expect((await db().select().from(billingMail)).length - mailBefore).toBe(2);
  const usage = await (await call('admin/coupons', 'GET', undefined, adminCookie)).json();
  expect(usage.items.find((c: { code: string }) => c.code === coupon)).toMatchObject({
    used: 1,
    reserved: 0,
  });
  const exportResult = await call(
    'admin/orders/export?courseId=' + id + '&status=paid',
    'GET',
    undefined,
    adminCookie,
  );
  expect(await exportResult.text()).toContain('"Arts, ""Paris"""');
  expect(
    (
      await (
        await call('admin/analytics/overview?courseId=' + id, 'GET', undefined, adminCookie)
      ).json()
    ).revenue,
  ).toEqual([expect.objectContaining({ amountMinor: 2996, currency: 'ILS' })]);
  for (let i = 0; i < 2; i++)
    expect(
      (await call('admin/billing/orders/' + s.orderId + '/refund', 'POST', undefined, adminCookie))
        .status,
    ).toBe(200);
  expect((await send(signedEvent(s, 'checkout.session.completed'))).status).toBe(200);
  expect(await readState()).toBe('refunded');
  expect(await peer.hasCourseAccess(buyer.id, id)).toBe(false);
});
it.each(['charge.dispute.created', 'charge.refunded'])(
  'processes %s before completed without granting access',
  async (type) => {
    await setSetting('payments.stripe', fixtureKeys);
    const id = await product();
    const order = await (await start(id)).json(),
      s = stripe.sessions.get(order.orderId)!;
    const reversal = signedEvent(s, type);
    for (const event of [reversal, signedEvent(s, 'checkout.session.completed'), reversal])
      expect((await send(event)).status).toBe(200);
    expect((await detail(s.orderId)).status).toBe(
      type === 'charge.refunded' ? 'refunded' : 'disputed',
    );
    expect(
      await db()
        .select()
        .from(billingEvents)
        .where(eq(billingEvents.id, JSON.parse(reversal.payload).id)),
    ).toHaveLength(1);
  },
);
it('free enrolment needs a session and works without Stripe; repeated request reuses the order', async () => {
  await setSetting('payments.stripe', null);
  const id = await product('0'),
    input = { courseId: id, locale: 'en', requestKey: randomUUID() };
  expect((await call('billing/enrol', 'POST', input)).status).toBe(401);
  const res = await call('billing/enrol', 'POST', input, learnerCookie);
  expect(res.status).toBe(200);
  const free = await res.json();
  expect(free).toMatchObject({ status: 'paid', checkoutUrl: null });
  expect(await (await call('billing/enrol', 'POST', input, learnerCookie)).json()).toEqual(free);
  expect(await db().select().from(orders).where(eq(orders.courseId, id))).toHaveLength(1);
  expect((await call('billing/checkout/' + free.orderId)).status).toBe(404);
});
it('releases an expired checkout reservation and rejects a mismatched payment amount', async () => {
  await setSetting('payments.stripe', fixtureKeys);
  const id = await product();
  await call(
    'admin/coupons',
    'POST',
    { code: 'FIXED', kind: 'fixed', amount: '4.00', currency: 'ILS', maxUses: 1 },
    adminCookie,
  );
  const first = await (await start(id, 'FIXED')).json(),
    s = stripe.sessions.get(first.orderId)!;
  expect(s.amount).toBe(3595);
  expect((await send(signedEvent({ ...s, amount: 10 }, 'checkout.session.completed'))).status).toBe(
    409,
  );
  expect((await send(signedEvent(s, 'checkout.session.expired'))).status).toBe(200);
  expect((await start(id, 'FIXED')).status).toBe(200);
});
it('records manual expiry, ignores an identical repeat and revokes the grant', async () => {
  const id = await product(),
    input = { courseId: id, email: learnerEmail, locale: 'he', expiresAt: '2099-01-01T00:00:00Z' };
  const grant = () => call('admin/billing/access/grant', 'POST', input, adminCookie);
  expect(await (await grant()).json()).toEqual({ changed: true, notification: 'queued' });
  expect(await (await grant()).json()).toEqual({ changed: false, notification: 'unchanged' });
  const res = await call(
    'admin/billing/access/revoke',
    'POST',
    { courseId: id, email: learnerEmail, locale: 'he' },
    adminCookie,
  );
  expect(await res.json()).toMatchObject({ changed: true });
});
it('accepts a paid guest without making their account authenticated or exposing the registration claim', async () => {
  await setSetting('payments.stripe', fixtureKeys);
  const courseId = await product(),
    email = randomUUID() + '@example.test',
    requestKey = randomUUID();
  const res = await call('billing/checkout', 'POST', {
    courseId,
    requestKey,
    locale: 'he',
    email,
  });
  expect(res.status).toBe(200);
  const { orderId } = await res.json(),
    s = stripe.sessions.get(orderId)!;
  expect((await send(signedEvent(s, 'checkout.session.completed'))).status).toBe(200);
  const row = await detail(orderId);
  expect(row.status).toBe('paid');
  expect(row.userId).toBeNull();
  expect(JSON.stringify(row)).not.toContain('claim');
  if (existsSync('modules/accounts/index.ts')) {
    const messages = (await db().select().from(billingMail)).map((row) =>
      messageSchema.parse(unseal('billing.email', row.payload)),
    );
    const confirmation = messages.find(
      (m) => m.orderId === orderId && m.template === 'confirmation',
    )!;
    const code = new URL(confirmation.claimUrl!).searchParams.get('code');
    const response = await call('accounts/register', 'POST', {
      email,
      name: 'Buyer',
      password: randomUUID(),
      locale: 'he',
      code,
    });
    expect(response.status).toBe(201);
    const claimed = await detail(orderId);
    const peer = await (await import('../server/peers')).courseAccess();
    expect(await peer.hasCourseAccess(claimed.userId, courseId)).toBe(true);
    await send(signedEvent(s, 'charge.refunded'));
    expect(await peer.hasCourseAccess(claimed.userId, courseId)).toBe(false);
  }
  expect(
    (await db().select().from(billingPayments).where(eq(billingPayments.orderId, orderId)))[0]
      .paidAt,
  ).toBeInstanceOf(Date);
});

it('retains partial refund revenue, and a full refund removes the remaining balance', async () => {
  const id = await product(),
    purchase = await (await start(id)).json(),
    s = stripe.sessions.get(purchase.orderId)!;
  await send(signedEvent(s, 'checkout.session.completed'));
  await send(signedEvent({ ...s, amount: 500 }, 'charge.refunded'));
  const getRevenue = async () =>
    (
      await (
        await call('admin/analytics/overview?courseId=' + id, 'GET', undefined, adminCookie)
      ).json()
    ).revenue;
  expect(await getRevenue()).toEqual([expect.objectContaining({ amountMinor: 3495 })]);
  expect((await detail(s.orderId)).reversedMinor).toBe(500);
  expect(
    (await call('admin/billing/orders/' + s.orderId + '/refund', 'POST', undefined, adminCookie))
      .status,
  ).toBe(200);
  expect(await getRevenue()).toEqual([expect.objectContaining({ amountMinor: 0 })]);
});
it('rejects inapplicable coupons and frees the last slot after a definitive provider rejection', async () => {
  const id = await product('1.01'),
    another = await product('5.00');
  for (const input of [
    { code: 'OTHER', courseId: another },
    { code: 'OLD', endsAt: '2001-01-01T00:00:00Z' },
    { code: 'LATER', startsAt: '2099-01-01T00:00:00Z' },
  ]) {
    expect(
      (await call('admin/coupons', 'POST', { kind: 'percent', percent: 10, ...input }, adminCookie))
        .status,
    ).toBe(201);
    expect((await start(id, input.code)).status).toBe(409);
  }
  await call(
    'admin/coupons',
    'POST',
    { code: 'ONECENT', kind: 'fixed', amount: '1', currency: 'ILS', maxUses: 1 },
    adminCookie,
  );
  const quote = await (await call('billing/courses/' + id + '/offer?coupon=onecent')).json();
  expect(quote).toMatchObject({ amountMinor: 1, discountMinor: 100, originalMinor: 101 });
  expect(await (await start(id, 'ONECENT')).json()).toMatchObject({
    status: 'cancelled',
    checkoutUrl: null,
  });
  expect(await (await start(another, 'ONECENT')).json()).toMatchObject({ status: 'pending' });
});
it('requires a verified mailbox before linking a guest purchase to an existing learner', async () => {
  const courseId = await product();
  const order = await (
    await call('billing/checkout', 'POST', {
      courseId,
      requestKey: randomUUID(),
      locale: 'en',
      email: learnerEmail,
    })
  ).json();
  await send(signedEvent(stripe.sessions.get(order.orderId)!, 'checkout.session.completed'));
  expect((await detail(order.orderId)).userId).toBeNull();
  // The emailed claim link opens in another browser: the matching account sees the order.
  const status = await call('billing/checkout/' + order.orderId, 'GET', undefined, learnerCookie);
  expect(status.status).toBe(200);
  expect(await status.json()).toMatchObject({ status: 'paid', claimable: true });
  expect((await call('billing/checkout/' + order.orderId)).status).toBe(404);
  const claim = () =>
    call('billing/checkout/' + order.orderId + '/claim', 'POST', { locale: 'en' }, learnerCookie);
  expect((await claim()).status).toBe(403);
  await db().update(user).set({ emailVerified: true }).where(eq(user.email, learnerEmail));
  expect((await claim()).status).toBe(200);
  expect((await detail(order.orderId)).userId).toBeTruthy();
  expect(
    await (await call('billing/checkout/' + order.orderId, 'GET', undefined, learnerCookie)).json(),
  ).toMatchObject({ claimable: false });
});

it.runIf(existsSync('modules/courses/index.ts'))(
  'reports enrolment, active learners, cohort completion and lesson drop-off from the learning API',
  async () => {
    const lessonId = randomUUID();
    const created = await call(
      'admin/courses',
      'POST',
      {
        slug: randomUUID(),
        status: 'published',
        defaultLocale: 'en',
        coverId: null,
        translations: { en: { title: 'Studio', description: 'A drawing lesson' } },
        sections: [
          {
            id: randomUUID(),
            status: 'published',
            titles: { en: 'Drawing' },
            lessons: [
              {
                id: lessonId,
                status: 'published',
                preview: false,
                translations: {
                  en: { title: 'Shape', blocks: [{ type: 'paragraph', text: 'Draw a circle.' }] },
                },
              },
            ],
          },
        ],
      },
      adminCookie,
    );
    expect(created.ok).toBe(true);
    const { id } = await created.json();
    expect(
      (
        await call(
          'billing/enrol',
          'POST',
          { courseId: id, requestKey: randomUUID(), locale: 'en' },
          learnerCookie,
        )
      ).status,
    ).toBe(200);
    const metrics = async (query = '') =>
      await (
        await call('admin/analytics/overview?courseId=' + id + query, 'GET', undefined, adminCookie)
      ).json();
    const progress = (data: unknown) =>
      call('courses/lessons/' + lessonId + '/progress?locale=en', 'POST', data, learnerCookie);
    expect((await progress({})).ok).toBe(true);
    const visited = await metrics();
    expect(visited).toMatchObject({ orders: 1, enrolments: 1, activeLearners: 1, completions: 0 });
    expect(visited.lessons).toEqual([
      expect.objectContaining({ lessonId, reached: 1, dropOff: 1, dropOffRate: 1 }),
    ]);
    expect((await progress({ complete: true })).ok).toBe(true);
    const complete = await metrics();
    expect(complete.courses).toEqual([
      expect.objectContaining({
        courseId: id,
        enrolments: 1,
        cohortCompleted: 1,
        completionRate: 1,
      }),
    ]);
    expect(complete.lessons).toEqual([
      expect.objectContaining({ lessonId, cohortCompleted: 1, dropOff: 0 }),
    ]);
    expect(await metrics('&from=2000-01-01T00:00:00Z&to=2000-02-01T00:00:00Z')).toMatchObject({
      orders: 0,
      enrolments: 0,
      activeLearners: 0,
      revenue: [],
    });
  },
);

it('settles a bundle once and a refund preserves an independent purchase', async () => {
  const first = await product(),
    second = await product();
  const original = await (await start(first)).json();
  expect(
    (await send(signedEvent(stripe.sessions.get(original.orderId)!, 'checkout.session.completed')))
      .status,
  ).toBe(200);
  const offer = await call(
    'admin/billing/offers',
    'POST',
    {
      kind: 'bundle',
      title: 'Two courses',
      courseIds: [first, second],
      amount: '50',
      currency: 'ILS',
    },
    adminCookie,
  );
  expect(offer.status).toBe(201);
  const purchase = await call(
    'billing/checkout',
    'POST',
    {
      offerId: (await offer.json()).id,
      courseId: [first, second].sort()[0],
      requestKey: randomUUID(),
      locale: 'he',
    },
    learnerCookie,
  );
  expect(purchase.status).toBe(200);
  const entry = stripe.sessions.get((await purchase.json()).orderId)!;
  expect(entry.amount).toBe(5000);
  const paid = signedEvent(entry, 'checkout.session.completed');
  expect((await send(paid)).status).toBe(200);
  const [buyer] = await db().select().from(user).where(eq(user.email, learnerEmail));
  const peer = await (await import('../server/peers')).courseAccess();
  expect(await peer.hasCourseAccess(buyer.id, second)).toBe(true);
  expect((await send(signedEvent(entry, 'charge.refunded'))).status).toBe(200);
  expect((await send(paid)).status).toBe(200);
  expect(await peer.hasCourseAccess(buyer.id, first)).toBe(true);
  expect(await peer.hasCourseAccess(buyer.id, second)).toBe(false);
});

async function planPurchase(kind: 'membership' | 'instalment', courseId: string, terms: object) {
  const created = await call(
    'admin/billing/offers',
    'POST',
    { kind, title: 'Studio', courseIds: [courseId], amount: '18', currency: 'ILS', ...terms },
    adminCookie,
  );
  expect(created.status).toBe(201);
  const buy = await call(
    'billing/checkout',
    'POST',
    { offerId: (await created.json()).id, courseId, locale: 'he', requestKey: randomUUID() },
    learnerCookie,
  );
  expect(buy.status).toBe(200);
  return (await buy.json()).orderId as string;
}
async function canLearn(id: string) {
  const [buyer] = await db().select().from(user).where(eq(user.email, learnerEmail));
  return (await (await import('../server/peers')).courseAccess()).hasCourseAccess(buyer.id, id);
}
it('renews a membership only on a paid invoice, cancels at period end and ignores old invoices after cancellation', async () => {
  const id = await product(),
    orderId = await planPurchase('membership', id, { interval: 'year' });
  expect(await canLearn(id)).toBe(false);
  const [payment] = await db()
    .select()
    .from(billingPayments)
    .where(eq(billingPayments.orderId, orderId));
  const anotherTab = () =>
    call(
      'billing/checkout',
      'POST',
      {
        offerId: payment.offerId,
        courseId: id,
        locale: 'he',
        requestKey: randomUUID(),
      },
      learnerCookie,
    );
  expect(await (await anotherTab()).json()).toMatchObject({ orderId });
  const initial = invoiceEvent(orderId, 1800, 'ils');
  expect((await send(initial)).status).toBe(200);
  expect(await canLearn(id)).toBe(true);
  expect((await anotherTab()).status).toBe(409);
  const renewal = invoiceEvent(orderId, 1800, 'ils', false);
  for (const e of [renewal, renewal]) expect((await send(e)).status).toBe(200);
  expect(
    await db().select().from(billingPayments).where(eq(billingPayments.planOrderId, orderId)),
  ).toHaveLength(2);
  const url = 'billing/plans/' + orderId + '/manage';
  expect(
    (await (await call(url, 'POST', { cancel: false, locale: 'he' }, learnerCookie)).json()).url,
  ).toContain('billing.stripe.test');
  expect((await call(url, 'POST', { cancel: true, locale: 'he' }, learnerCookie)).status).toBe(200);
  expect(await canLearn(id)).toBe(true);
  expect((await send(subscriptionEvent(orderId, 'canceled'))).status).toBe(200);
  expect(await canLearn(id)).toBe(false);
  expect((await send(initial)).status).toBe(200);
  expect(await canLearn(id)).toBe(false);
});
it('sets a finite instalment schedule, preserves access during retries, revokes on final failure and records an override', async () => {
  const id = await product(),
    orderId = await planPurchase('instalment', id, { instalments: 3 });
  expect(
    (
      await send(
        signedObject('checkout.session.completed', {
          mode: 'setup',
          id: stripe.sessions.get(orderId)!.id,
          customer: 'cus_' + orderId,
          setup_intent: 'seti_' + orderId,
          metadata: { courses_order_id: orderId },
        }),
      )
    ).status,
  ).toBe(200);
  expect(stripe.schedules.get(orderId)?.get('phases[0][duration][interval_count]')).toBe('3');
  expect(stripe.schedules.get(orderId)?.get('end_behavior')).toBe('cancel');
  expect(await canLearn(id)).toBe(false);
  expect((await send(invoiceEvent(orderId, 1800, 'ils'))).status).toBe(200);
  expect(await canLearn(id)).toBe(true);
  const failed = () =>
    signedObject('invoice.payment_failed', {
      id: 'in_retry',
      customer: 'cus_' + orderId,
      parent: {
        subscription_details: {
          metadata: { courses_order_id: orderId },
          subscription: 'sub_' + orderId,
        },
      },
    });
  stripe.subscriptionStatus.set('sub_' + orderId, 'past_due');
  expect((await send(failed())).status).toBe(200);
  expect(await canLearn(id)).toBe(true);
  stripe.subscriptionStatus.set('sub_' + orderId, 'unpaid');
  expect((await send(failed())).status).toBe(200);
  expect(await canLearn(id)).toBe(false);
  expect(
    (
      await call(
        'admin/billing/orders/' + orderId + '/override',
        'POST',
        { keepAccess: true },
        adminCookie,
      )
    ).status,
  ).toBe(200);
  expect(await canLearn(id)).toBe(true);
  expect(
    (await detail(orderId)).events.some((e: { kind: string }) => e.kind === 'instalment.override'),
  ).toBe(true);
});
it('allocates contiguous invoice numbers concurrently, snapshots legal details, renders Hebrew and credits the original tax', async () => {
  const config = await getSetting('billing.selling');
  try {
    await setSetting('billing.selling', {
      ...config,
      rateBps: 1800,
      taxBehavior: 'exclusive',
      sellerName: 'Example school',
      sellerTaxId: 'TEST-123',
    });
    const products = await Promise.all([product('10'), product('20')]);
    const purchases = await Promise.all(
      products.map(async (id) => (await (await start(id)).json()).orderId as string),
    );
    const docs = await Promise.all(
      purchases.map(async (orderId, i) => {
        const session = stripe.sessions.get(orderId)!;
        expect(session.amount).toBe(1180 * (i + 1));
        expect((await send(signedEvent(session, 'checkout.session.completed'))).status).toBe(200);
        const [doc] = await db()
          .select()
          .from(billingDocuments)
          .where(eq(billingDocuments.orderId, orderId));
        expect(doc).toMatchObject({
          locale: 'he',
          sellerTaxId: 'TEST-123',
          netMinor: 1000 * (i + 1),
          taxMinor: 180 * (i + 1),
          totalMinor: 1180 * (i + 1),
        });
        return doc;
      }),
    );
    expect(Math.abs(docs[0].number - docs[1].number)).toBe(1);
    const path = 'billing/orders/' + purchases[0] + '/documents/' + docs[0].number;
    const response = await call(path, 'GET', undefined, learnerCookie);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    const { PDFDocument } = await import('pdf-lib');
    expect((await PDFDocument.load(await response.arrayBuffer())).getTitle()).toContain('חשבונית');
    expect((await call(path)).status).toBe(404);
    await setSetting('billing.selling', { ...config, sellerName: 'Changed' });
    expect(
      (await send(signedEvent(stripe.sessions.get(purchases[0])!, 'charge.refunded'))).status,
    ).toBe(200);
    const notes = await db()
      .select()
      .from(billingDocuments)
      .where(eq(billingDocuments.orderId, purchases[0]));
    expect(notes).toContainEqual(
      expect.objectContaining({
        kind: 'credit',
        invoiceNumber: docs[0].number,
        sellerName: 'Example school',
        taxMinor: 180,
      }),
    );
  } finally {
    await setSetting('billing.selling', config);
  }
});
it('attributes a personal link within the signed window, records a manual payout and reverses commission on refund', async () => {
  const config = await getSetting('billing.selling');
  try {
    await setSetting('billing.selling', { ...config, affiliateEnabled: true, commissionBps: 1500 });
    const affiliate = await signup('learner');
    expect((await call('billing/affiliates', 'POST', undefined, affiliate.cookie)).status).toBe(
      200,
    );
    const [who] = await db().select().from(user).where(eq(user.email, affiliate.email));
    const { affiliateResults } = await import('../server/affiliates'),
      profile = await affiliateResults(who.id);
    const visit = await call('billing/referral/' + profile!.code + '?locale=he');
    expect(visit.status).toBe(302);
    const cookie = visit.headers.getSetCookie()[0].split(';')[0];
    const id = await product('20');
    const order = await call(
      'billing/checkout',
      'POST',
      { courseId: id, locale: 'he', requestKey: randomUUID() },
      learnerCookie + '; ' + cookie,
    );
    expect(order.status).toBe(200);
    const orderId = (await order.json()).orderId,
      session = stripe.sessions.get(orderId)!;
    expect((await send(signedEvent(session, 'checkout.session.completed'))).status).toBe(200);
    expect((await affiliateResults(who.id))!.totals[0].earned).toBe(300);
    expect(
      (
        await call(
          'admin/billing/payouts',
          'POST',
          { affiliateId: who.id, currency: 'ILS', amount: '1', reference: 'manual-1' },
          adminCookie,
        )
      ).status,
    ).toBe(201);
    expect((await send(signedEvent(session, 'charge.refunded'))).status).toBe(200);
    expect((await affiliateResults(who.id))!.totals[0]).toMatchObject({ earned: 0, paid: 100 });
  } finally {
    await setSetting('billing.selling', config);
  }
});
it('verifies Grow callbacks against the merchant process, handles duplicates, early reversals, refunds and owner-recorded bank disputes', async () => {
  const grow = await startGrowFixture(),
    contact = { fullName: 'Studio Learner', phone: '0500000000' };
  process.env.COURSES_TEST_GROW_ORIGIN = grow.origin;
  try {
    expect(
      (await call('admin/billing/grow', 'PUT', { keys: growFixtureKeys }, adminCookie)).status,
    ).toBe(200);
    expect(
      await (await call('admin/billing/grow/check', 'POST', contact, adminCookie)).json(),
    ).toEqual({ connected: true });
    const [raw] = await db().select().from(settings).where(eq(settings.key, 'billing.grow'));
    expect(JSON.stringify(raw.value)).not.toContain(growFixtureKeys.pageCode);
    for (const scenario of ['refund', 'early', 'dispute']) {
      const id = await product();
      const result = await call(
        'billing/checkout',
        'POST',
        {
          courseId: id,
          provider: 'grow',
          growContact: contact,
          locale: 'he',
          requestKey: randomUUID(),
        },
        learnerCookie,
      );
      expect(result.status).toBe(200);
      const { orderId, checkoutUrl } = await result.json(),
        p = grow.processes.get(new URL(checkoutUrl).pathname.split('/').pop()!)!;
      const purchase = {
        transactionId: randomUUID(),
        transactionToken: randomUUID(),
        statusCode: '2',
        sum: p.sum,
      };
      const credit = {
        transactionId: randomUUID(),
        transactionToken: randomUUID(),
        statusCode: '6',
        sum: p.sum,
      };
      const deliver = (row = purchase, url = p.notifyUrl) =>
        apiApp.request(url, {
          method: 'POST',
          body: new URLSearchParams({
            'data[transactionId]': row.transactionId,
            'data[transactionToken]': row.transactionToken,
            'data[statusCode]': '2',
          }),
        });
      const tampered = new URL(p.notifyUrl);
      tampered.searchParams.set('proof', '0'.repeat(64));
      expect((await deliver(purchase, tampered.href)).status).toBe(400);
      expect((await deliver()).status).toBe(409);
      expect(await canLearn(id)).toBe(false);
      p.transactions.push(purchase);
      if (scenario === 'early') {
        p.transactions.push(credit);
        expect((await deliver(credit)).status).toBe(200);
        expect((await deliver()).status).toBe(200);
        expect(await canLearn(id)).toBe(false);
      } else {
        expect((await deliver()).status).toBe(200);
        expect((await deliver()).status).toBe(200);
        expect(await canLearn(id)).toBe(true);
        expect(grow.approvals.has(purchase.transactionId)).toBe(true);
        if (scenario === 'refund') {
          expect(
            (
              await call(
                'admin/billing/orders/' + orderId + '/refund',
                'POST',
                undefined,
                adminCookie,
              )
            ).status,
          ).toBe(200);
          expect(grow.refunds.has(purchase.transactionId)).toBe(true);
        } else {
          const path = 'admin/billing/orders/' + orderId + '/grow-dispute';
          expect((await call(path, 'POST', { reference: 'test-case' }, learnerCookie)).status).toBe(
            403,
          );
          expect((await call(path, 'POST', { reference: 'test-case' }, adminCookie)).status).toBe(
            200,
          );
          expect((await detail(orderId)).status).toBe('disputed');
        }
        expect((await deliver()).status).toBe(200);
        expect(await canLearn(id)).toBe(false);
      }
    }
  } finally {
    delete process.env.COURSES_TEST_GROW_ORIGIN;
    await setSetting('billing.grow', null);
    await grow.close();
  }
});

it('reminds a consenting address once, honors unsubscribe and attributes the recovered checkout', async () => {
  const email = await import('../../../platform/email'),
    deliver = vi.spyOn(email, 'sendRenderedEmail').mockResolvedValue({ status: 'sent' });
  const config = await getSetting('billing.selling');
  const { sendRecovery } = await import('../server/recovery');
  try {
    await setSetting('billing.selling', { ...config, recoveryEnabled: true });
    const courseId = await product(),
      email = 'abandoned-' + randomUUID() + '@example.test';
    const buy = async (consent: boolean, cookie?: string) => {
      const response = await call(
        'billing/checkout',
        'POST',
        { courseId, email, requestKey: randomUUID(), locale: 'he', recoveryConsent: consent },
        cookie,
      );
      expect(response.status).toBe(200);
      return (await response.json()).orderId as string;
    };
    await sendRecovery(await buy(false));
    expect(deliver).not.toHaveBeenCalled();
    const original = await buy(true);
    await Promise.all([sendRecovery(original), sendRecovery(original)]);
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver.mock.calls[0][0].html).toContain('dir="rtl"');
    const [payment] = await db()
      .select()
      .from(billingPayments)
      .where(eq(billingPayments.orderId, original));
    const visit = await call('billing/recovery/' + payment.recoveryToken);
    const cookie = visit.headers.getSetCookie()[0].split(';')[0];
    expect(visit.status).toBe(302);
    const recovered = await buy(false, cookie),
      session = stripe.sessions.get(recovered)!;
    expect((await send(signedEvent(session, 'checkout.session.completed'))).status).toBe(200);
    const report = await (
      await call('admin/analytics/overview?courseId=' + courseId, 'GET', undefined, adminCookie)
    ).json();
    expect(report.selling.sales[0].recovered).toBe(1);
    expect(
      (await call('billing/recovery/' + payment.recoveryToken + '/unsubscribe', 'POST')).status,
    ).toBe(200);
    await sendRecovery(await buy(true));
    expect(deliver).toHaveBeenCalledTimes(1);
  } finally {
    deliver.mockRestore();
    await setSetting('billing.selling', config);
  }
});

it('uses the Stripe Tax settlement total and checks it against the immutable price', async () => {
  const config = await getSetting('billing.selling');
  try {
    await setSetting('billing.selling', { ...config, taxMode: 'stripe', taxBehavior: 'exclusive' });
    const id = await product('10'),
      res = await (await start(id)).json(),
      s = stripe.sessions.get(res.orderId)!;
    const event = (total: number) =>
      signedObject('checkout.session.completed', {
        mode: 'payment',
        id: s.id,
        payment_intent: s.intentId,
        metadata: { courses_order_id: s.orderId },
        currency: 'ils',
        payment_status: 'paid',
        amount_total: total,
        total_details: { amount_tax: 180 },
      });
    expect((await send(event(1190))).status).toBe(409);
    expect((await send(event(1180))).status).toBe(200);
    expect(await detail(s.orderId)).toMatchObject({
      taxMinor: 180,
      netMinor: 1000,
      amountMinor: 1180,
    });
  } finally {
    await setSetting('billing.selling', config);
  }
});

/**
 * Selling journey in English and Hebrew against the Stripe test double: the owner connects
 * Stripe, prices a course and creates a one-use coupon; a learner buys with the coupon and
 * gains access; an admin refunds from the order screen and the access is removed.
 *
 * The app reaches the double at COURSES_TEST_STRIPE_ORIGIN. This process runs the double on
 * STRIPE_FIXTURE_HOST:STRIPE_FIXTURE_PORT so both share its session map and signing secret:
 * CI pins the port inside the isolated test network (docker-compose.ci.yml); a local run sets
 * the same port for the app and this runner. No real Stripe account is involved.
 */
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { growFixtureKeys } from '../../modules/billing/tests/grow-fixture';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import billingEn from '../../modules/billing/messages/en.json' with { type: 'json' };
import billingHe from '../../modules/billing/messages/he.json' with { type: 'json' };
import couponsEn from '../../modules/coupons/messages/en.json' with { type: 'json' };
import couponsHe from '../../modules/coupons/messages/he.json' with { type: 'json' };
import ordersEn from '../../modules/orders/messages/en.json' with { type: 'json' };
import ordersHe from '../../modules/orders/messages/he.json' with { type: 'json' };
import analyticsEn from '../../modules/analytics/messages/en.json' with { type: 'json' };
import analyticsHe from '../../modules/analytics/messages/he.json' with { type: 'json' };
import {
  fixtureKeys,
  signedEvent,
  invoiceEvent,
  subscriptionEvent,
  startStripeFixture,
} from '../../modules/billing/tests/stripe-fixture';

const texts = {
  en: { billing: billingEn, coupons: couponsEn, orders: ordersEn, analytics: analyticsEn },
  he: { billing: billingHe, coupons: couponsHe, orders: ordersHe, analytics: analyticsHe },
};
const owner = {
  email: process.env.E2E_OWNER_EMAIL || 'owner@courses.test',
  password: process.env.E2E_OWNER_PASSWORD || 'owner-password-e2e',
  name: 'School Owner',
};
// The course page shows its access panel twice (phone and computer layouts); tests use the visible one.
const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');

let stripe: Awaited<ReturnType<typeof startStripeFixture>>;
test.beforeAll(async () => {
  stripe = await startStripeFixture(
    process.env.STRIPE_FIXTURE_HOST ?? '127.0.0.1',
    Number(process.env.STRIPE_FIXTURE_PORT ?? 0),
  );
});
test.afterAll(async () => {
  await stripe?.close();
});

/** Sign in through the accounts API, waiting out the per-address sign-in rate limit. */
async function signIn(request: APIRequestContext, email: string, password: string, locale: string) {
  await expect(async () => {
    const response = await request.post('/api/accounts/sign-in', {
      data: { email, password, locale },
    });
    expect(response.status()).toBe(200);
  }).toPass({ timeout: 45_000 });
}

/** Claim a fresh installation with the shared test owner, or sign in as that owner. */
async function signInOwner(request: APIRequestContext) {
  const status = await (await request.get('/api/setup/status')).json();
  if (status.state === 'unclaimed') {
    const claim = await request.post('/api/setup/claim', {
      data: { code: process.env.SETUP_CODE, ...owner },
    });
    expect(claim.status(), 'setup claim needs SETUP_CODE').toBe(201);
  }
  await signIn(request, owner.email, owner.password, 'en');
  if (status.state !== 'completed') await request.post('/api/setup/complete', { data: {} });
  // Earlier journeys may leave the school invitation-only; buyers here register themselves.
  const open = await request.patch('/api/admin/settings', {
    data: { section: 'signup', value: { mode: 'open', confirmEmail: false } },
  });
  expect(open.ok(), await open.text()).toBe(true);
}

async function createCourse(request: APIRequestContext, slug: string, title: string) {
  const response = await request.post('/api/admin/courses', {
    data: {
      slug,
      status: 'published',
      defaultLocale: 'en',
      coverId: null,
      translations: { en: { title, description: 'A course sold in the browser journey.' } },
      sections: [
        {
          id: randomUUID(),
          status: 'published',
          titles: { en: 'Start here' },
          lessons: [
            {
              id: randomUUID(),
              status: 'published',
              preview: false,
              translations: {
                en: { title: 'Welcome', blocks: [{ type: 'paragraph', text: 'Hello.' }] },
              },
            },
          ],
        },
      ],
    },
  });
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()).id as string;
}

async function chooseOption(page: Page, label: string, option: string) {
  await page.getByRole('dialog').getByRole('combobox', { name: label, exact: true }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

async function hasAccess(request: APIRequestContext, courseId: string) {
  const response = await request.get('/api/courses/mine');
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { id: string }[]).some((c) => c.id === courseId);
}

for (const locale of ['en', 'he'] as const) {
  test('learner buys with a coupon and an admin refund removes access in ' + locale, async ({
    browser,
  }, info) => {
    test.setTimeout(120_000);
    const t = texts[locale];
    const shot = (page: Page, name: string) =>
      page.screenshot({ path: info.outputPath(name + '-' + locale + '.png'), fullPage: true });
    const run = randomUUID().slice(0, 8);
    const title = (locale === 'he' ? 'קורס מכירה ' : 'Selling course ') + run;
    const code = ('SAVE' + run).toUpperCase();

    // Owner: connect Stripe, price the course and create a one-use coupon, all in the browser.
    const ownerContext = await browser.newContext({ locale });
    const admin = await ownerContext.newPage();
    await signInOwner(ownerContext.request);
    const courseId = await createCourse(ownerContext.request, 'selling-' + run, title);

    await admin.goto('/' + locale + '/admin/payments');
    await expect(admin.locator('html')).toHaveAttribute('dir', locale === 'he' ? 'rtl' : 'ltr');
    await expect(admin.getByRole('heading', { level: 1, name: t.billing.payments.title })).toBeVisible();
    // Stripe and Grow are equal cards; each opens its own connection sheet. The other
    // language's run may already have connected Stripe, which turns Connect into Manage.
    await admin
      .getByRole('button', {
        name: new RegExp('^(' + t.billing.payments.connectStripe + '|' + t.billing.payments.manageStripe + ')$'),
      })
      .click();
    await admin.getByLabel(t.billing.payments.secretKey, { exact: true }).fill(fixtureKeys.secretKey);
    await admin.getByLabel(t.billing.payments.webhookSecret, { exact: true }).fill(fixtureKeys.webhookSecret);
    await admin.getByRole('button', { name: t.billing.payments.save }).click();
    await expect(admin.getByText(t.billing.payments.saved)).toBeVisible();
    await expect(admin.getByText(t.billing.payments.testTitle)).toBeVisible();
    await expect(admin.getByText('/api/billing/webhook')).toBeVisible();
    await admin.getByRole('button', { name: t.billing.payments.verify }).click();
    await expect(admin.getByText(t.billing.payments.verified)).toBeVisible();
    await shot(admin, 'payments');

    await admin.goto('/' + locale + '/admin/prices');
    await admin
      .getByRole('button', { name: fill(t.billing.prices.editFor, { title }) })
      .click();
    const priceDialog = admin.getByRole('dialog');
    await priceDialog.getByRole('textbox', { name: t.billing.prices.amount, exact: true }).fill('49.90');
    await chooseOption(admin, t.billing.prices.currency, 'ILS');
    await priceDialog.getByRole('button', { name: t.billing.prices.save }).click();
    await expect(admin.getByText(t.billing.prices.saved)).toBeVisible();
    await expect(admin.getByRole('region', { name: title })).toContainText(t.billing.prices.onSale);
    await shot(admin, 'prices');

    await admin.goto('/' + locale + '/admin/coupons');
    await admin.getByRole('button', { name: t.coupons.new }).click();
    const couponDialog = admin.getByRole('dialog');
    await couponDialog.getByRole('textbox', { name: t.coupons.code, exact: true }).fill(code);
    await couponDialog.getByRole('spinbutton', { name: t.coupons.percentValue }).fill('20');
    await chooseOption(admin, t.coupons.course, title);
    await couponDialog.getByRole('spinbutton', { name: t.coupons.maxUses }).fill('1');
    await couponDialog.getByRole('button', { name: t.coupons.create }).click();
    await expect(admin.getByText(fill(t.coupons.created, { code }))).toBeVisible();
    await expect(admin.getByRole('region', { name: code, exact: true })).toContainText(
      fill(t.coupons.usesOf, { used: '0', max: '1' }),
    );
    await shot(admin, 'coupons');

    // Learner: register, open the course, apply the coupon and pay through Checkout.
    const learnerContext = await browser.newContext({ locale });
    const learner = await learnerContext.newPage();
    const email = 'buyer-' + run + '@example.test';
    const password = randomUUID();
    const register = await learnerContext.request.post('/api/accounts/register', {
      data: { name: 'Course Buyer', email, password, locale },
    });
    expect(register.status()).toBe(201);
    await signIn(learnerContext.request, email, password, locale);
    let checkoutUrl = '';
    await learner.route('https://checkout.stripe.test/**', (route) => {
      checkoutUrl = route.request().url();
      return route.fulfill({ contentType: 'text/html', body: '<title>Stripe Checkout</title>' });
    });

    await learner.goto('/' + locale + '/courses/selling-' + run);
    const purchase = learner.locator('[data-slot=purchase]:visible');
    await expect(purchase).toContainText(/49[.,]9/);
    await purchase.getByRole('button', { name: t.billing.slot.haveCoupon }).click();
    await purchase.getByLabel(t.billing.slot.coupon, { exact: true }).fill(code.toLowerCase());
    await purchase.getByRole('button', { name: t.billing.slot.apply }).click();
    await expect(purchase).toContainText(fill(t.billing.slot.applied, { code }));
    await expect(purchase).toContainText(/39[.,]92/);
    await shot(learner, 'purchase');
    await purchase.getByRole('button', { name: t.billing.slot.buy }).click();
    await expect.poll(() => checkoutUrl).toContain('cs_test_');

    const orderId = checkoutUrl.split('cs_test_')[1]!;
    const record = stripe.sessions.get(orderId)!;
    expect(record.amount).toBe(3992);
    expect(record.currency).toBe('ils');
    // Stripe delivers the completion twice; access is granted exactly once.
    const completed = signedEvent(record, 'checkout.session.completed');
    for (let i = 0; i < 2; i++) {
      const delivered = await learnerContext.request.post('/api/billing/webhook', {
        headers: { 'content-type': 'application/json', 'stripe-signature': completed.signature },
        data: completed.payload,
      });
      expect(delivered.ok()).toBe(true);
    }
    await learner.goto(record.successUrl);
    await expect(
      learner.getByRole('heading', { level: 1, name: t.billing.checkout.paidTitle }),
    ).toBeVisible();
    await expect(learner.getByRole('link', { name: t.billing.checkout.open })).toBeVisible();
    await shot(learner, 'return');
    expect(await hasAccess(learnerContext.request, courseId)).toBe(true);

    // Admin: the order shows the coupon and its history; a full refund removes the access.
    await admin.goto('/' + locale + '/admin/orders');
    await admin.getByRole('searchbox', { name: t.orders.search }).fill(email);
    await admin.getByRole('searchbox', { name: t.orders.search }).press('Enter');
    const row = admin.getByRole('row', { name: new RegExp(email) });
    await expect(row).toContainText(code);
    await expect(row).toContainText(t.billing.status.paid);
    await shot(admin, 'orders');
    await row.getByRole('link').first().click();
    await expect(admin.getByText(t.billing.events.checkout_session_completed)).toHaveCount(1);
    await admin.getByRole('button', { name: t.orders.refund }).click();
    await admin.getByRole('button', { name: /3[.,]?992|39[.,]92/ }).click();
    await expect(admin.getByText(t.orders.refunded)).toBeVisible();
    await expect(admin.getByText(t.billing.events.admin_refund)).toBeVisible();
    await shot(admin, 'order');
    // Stripe's own refund notice arrives afterwards and changes nothing.
    const refunded = signedEvent(record, 'charge.refunded');
    const late = await learnerContext.request.post('/api/billing/webhook', {
      headers: { 'content-type': 'application/json', 'stripe-signature': refunded.signature },
      data: refunded.payload,
    });
    expect(late.ok()).toBe(true);
    // A replayed completion cannot move the refunded order back to paid.
    const replay = await learnerContext.request.post('/api/billing/webhook', {
      headers: { 'content-type': 'application/json', 'stripe-signature': completed.signature },
      data: completed.payload,
    });
    expect(replay.ok()).toBe(true);
    await admin.reload();
    await expect(admin.getByRole('main')).toContainText(t.billing.status.refunded);

    expect(await hasAccess(learnerContext.request, courseId)).toBe(false);
    await learner.goto('/' + locale + '/checkout/' + orderId);
    await expect(
      learner.getByRole('heading', { level: 1, name: t.billing.checkout.refundedTitle }),
    ).toBeVisible();
    await learner.goto('/' + locale + '/courses/selling-' + run);
    await expect(learner.locator('[data-slot=purchase]:visible')).toBeVisible();

    await admin.goto('/' + locale + '/admin/analytics');
    await expect(admin.getByRole('heading', { level: 1, name: t.analytics.title })).toBeVisible();
    await shot(admin, 'analytics');

    await ownerContext.close();
    await learnerContext.close();
  });
}

for (const locale of ['en', 'he'] as const) {
  test('free one-click enrolment and manual access in ' + locale, async ({ browser }, info) => {
    test.setTimeout(90_000);
    const t = texts[locale];
    const shot = (page: Page, name: string) =>
      page.screenshot({ path: info.outputPath(name + '-' + locale + '.png'), fullPage: true });
    const run = randomUUID().slice(0, 8);
    const ownerContext = await browser.newContext({ locale });
    await signInOwner(ownerContext.request);
    const freeId = await createCourse(ownerContext.request, 'free-' + run, 'Free course ' + run);
    const giftTitle = 'Gift course ' + run;
    const giftId = await createCourse(ownerContext.request, 'gift-' + run, giftTitle);

    const learnerContext = await browser.newContext({ locale });
    const learner = await learnerContext.newPage();
    const email = 'learner-' + run + '@example.test';
    const password = randomUUID();
    expect(
      (
        await learnerContext.request.post('/api/accounts/register', {
          data: { name: 'Free Learner', email, password, locale },
        })
      ).status(),
    ).toBe(201);
    await signIn(learnerContext.request, email, password, locale);

    // A course without a price is free: one click enrols, with no payment provider involved.
    await learner.goto('/' + locale + '/courses/free-' + run);
    const purchase = learner.locator('[data-slot=purchase]:visible');
    await expect(purchase).toContainText(t.billing.slot.free);
    await purchase.getByRole('button', { name: t.billing.slot.enrol }).click();
    await expect(
      learner.getByRole('heading', { level: 1, name: t.billing.checkout.paidTitle }),
    ).toBeVisible();
    expect(await hasAccess(learnerContext.request, freeId)).toBe(true);

    // An admin grants access by hand with an end date, then takes it back.
    const admin = await ownerContext.newPage();
    await admin.goto('/' + locale + '/admin/access');
    await admin.getByRole('button', { name: t.billing.access.grant }).first().click();
    const form = admin.getByRole('form', { name: t.billing.access.grantTitle });
    await form.getByRole('textbox', { name: t.billing.access.email }).fill(email);
    await form.getByRole('combobox', { name: t.billing.access.course }).click();
    await admin.getByRole('option', { name: giftTitle, exact: true }).click();
    const end = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    // The label also says "Optional", and the ⓘ beside it names the field too.
    await form.locator('input[name=expires]').fill(end);
    await form.getByRole('button', { name: t.billing.access.grant }).click();
    await expect(
      admin.getByText(new RegExp(t.billing.access.granted + '|' + t.billing.access.grantedNoMail)),
    ).toBeVisible();
    // Access is grouped by course: the person's row sits in the course's own card.
    const row = admin.getByRole('region', { name: giftTitle }).getByRole('row', { name: new RegExp(email) });
    await expect(row).toBeVisible();
    expect(await hasAccess(learnerContext.request, giftId)).toBe(true);
    await shot(admin, 'access');
    await row.getByRole('button').click();
    await admin.getByRole('menuitem', { name: t.billing.access.revoke }).click();
    await admin.getByRole('dialog').getByRole('button', { name: t.billing.access.revokeConfirm }).click();
    await expect(
      admin.getByText(new RegExp(t.billing.access.revoked + '|' + t.billing.access.revokedNoMail)),
    ).toBeVisible();
    await expect(admin.getByRole('row', { name: new RegExp(email) })).toHaveCount(0);
    expect(await hasAccess(learnerContext.request, giftId)).toBe(false);
    expect(await hasAccess(learnerContext.request, freeId)).toBe(true);

    // On a phone the admin lists stack into cards; nothing scrolls sideways.
    await admin.setViewportSize({ width: 390, height: 844 });
    for (const path of ['/admin/orders', '/admin/coupons', '/admin/prices', '/admin/analytics']) {
      await admin.goto('/' + locale + path);
      await expect(admin.getByRole('heading', { level: 1 })).toBeVisible();
      expect(
        await admin.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBeLessThanOrEqual(0);
    }
    await shot(admin, 'orders-phone');
    await admin.setViewportSize({ width: 1280, height: 720 });

    // Without Stripe, a paid course says so to admins and cannot be bought by anyone.
    const priced = await ownerContext.request.put('/api/admin/billing/courses/' + giftId + '/price', {
      data: { amount: '10', currency: 'USD' },
    });
    expect(priced.ok()).toBe(true);
    const connected = await ownerContext.request.put('/api/admin/billing/connection', {
      data: { keys: fixtureKeys },
    });
    expect(connected.ok()).toBe(true);
    await admin.goto('/' + locale + '/admin/payments');
    // Disconnecting sits in Stripe's own sheet, behind Manage.
    await admin.getByRole('button', { name: t.billing.payments.manageStripe }).click();
    await admin.getByRole('button', { name: t.billing.payments.disconnect }).click();
    await admin.getByRole('dialog').getByRole('button', { name: t.billing.payments.disconnectConfirm }).click();
    await expect(admin.getByText(t.billing.payments.disconnected)).toBeVisible();
    // The Stripe card offers to connect again.
    await expect(admin.getByRole('button', { name: t.billing.payments.connectStripe })).toBeVisible();
    await admin.goto('/' + locale + '/admin/prices');
    await expect(admin.getByText(t.billing.prices.notConnectedTitle)).toBeVisible();
    await expect(admin.getByRole('region', { name: giftTitle })).toContainText(
      t.billing.prices.unavailable,
    );
    await shot(admin, 'prices-unconnected');
    await admin.goto('/' + locale + '/courses/gift-' + run);
    await expect(admin.locator('[data-slot=purchase]:visible')).toHaveCount(0);
    await expect(admin.getByText(t.billing.slot.adminTitle).filter({ visible: true })).toBeVisible();
    await learner.goto('/' + locale + '/courses/gift-' + run);
    await expect(
      learner.getByText(t.billing.slot.unavailableTitle).filter({ visible: true }),
    ).toBeVisible();
    await expect(learner.getByRole('button', { name: t.billing.slot.buy })).toHaveCount(0);
    const refused = await learnerContext.request.post('/api/billing/checkout', {
      data: { courseId: giftId, requestKey: randomUUID(), locale },
    });
    expect(refused.status()).toBe(503);
    await shot(learner, 'unavailable');

    await ownerContext.close();
    await learnerContext.close();
  });
}

for (const locale of ['en', 'he'] as const) {
  test(
    'selling plans: buy a membership and a bundle, cancel and refund in ' + locale,
    async ({ browser }, info) => {
      test.setTimeout(240000);
      const t = texts[locale].billing,
        suffix = randomUUID().slice(0, 8);
      const ownerContext = await browser.newContext({ locale }),
        memberContext = await browser.newContext({
          locale,
          viewport: { width: locale === 'he' ? 390 : 1280, height: 850 },
        });
      try {
        const admin = await ownerContext.newPage(),
          learner = await memberContext.newPage();
        await signInOwner(ownerContext.request);
        const connect = await ownerContext.request.put('/api/admin/billing/connection', {
          data: { keys: fixtureKeys },
        });
        expect(connect.ok()).toBe(true);
        const grow = await ownerContext.request.put('/api/admin/billing/grow', { data: { keys: growFixtureKeys } });
        expect(grow.ok()).toBe(true);
        const courses = [];
        for (let i = 0; i < 2; i++)
          courses.push(
            await createCourse(
              ownerContext.request,
              'plan-' + suffix + '-' + i,
              (locale === 'he' ? 'קורס סטודיו ' : 'Studio course ') + (i + 1) + ' ' + suffix,
            ),
          );
        const membership = (locale === 'he' ? 'מנוי סטודיו ' : 'Studio membership ') + suffix;
        const bundle = (locale === 'he' ? 'חבילת סטודיו ' : 'Studio bundle ') + suffix;
        for (const [kind, title, courseIds] of [
          ['membership', membership, [courses[0]]],
          ['bundle', bundle, courses],
        ] as const) {
          const res = await ownerContext.request.post('/api/admin/billing/offers', {
            data: {
              title,
              kind,
              courseIds,
              amount: '24',
              currency: 'ILS',
              interval: kind === 'membership' ? 'month' : undefined,
            },
          });
          expect(res.ok(), await res.text()).toBe(true);
        }
        await admin.goto('/' + locale + '/admin/offers');
        await expect(admin.getByRole('heading', { name: membership })).toBeVisible();
        const email = 'member-' + suffix + '@example.test',
          password = randomUUID();
        expect(
          (
            await memberContext.request.post('/api/accounts/register', {
              data: { name: 'Studio Learner', email, password, locale },
            })
          ).status(),
        ).toBe(201);
        await signIn(memberContext.request, email, password, locale);
        await learner.route('https://checkout.stripe.test/**', (r) =>
          r.fulfill({ contentType: 'text/html', body: '<title>Checkout</title>' }),
        );
        async function deliver(e: ReturnType<typeof signedEvent>) {
          const response = await memberContext.request.post('/api/billing/webhook', {
            headers: { 'content-type': 'application/json', 'stripe-signature': e.signature },
            data: e.payload,
          });
          expect(response.ok(), await response.text()).toBe(true);
        }
        async function buy(title: string, isMembership: boolean) {
          await learner.goto('/' + locale + '/offers');
          const card = learner.getByRole('region', { name: title, exact: true });
          await expect(card.getByRole('button', { name: t.slot.buy })).toBeEnabled();
          if (isMembership) {
            await learner.screenshot({
              path: info.outputPath('offers-' + locale + '.png'),
              fullPage: true,
            });
            const audit = await new AxeBuilder({ page: learner })
              .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
              .analyze();
            expect(
              audit.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
            ).toEqual([]);
            expect(
              await learner.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            ).toBe(true);
          }
          if (!isMembership) {
            await card.getByRole('radio', { name: t.slot.grow, exact: true }).check();
            await expect(card.getByLabel(t.slot.growPhone, { exact: true })).toBeVisible();
            await card.getByRole('radio', { name: t.slot.stripe, exact: true }).check();
          }
          await card.getByRole('button', { name: t.slot.buy }).click();
          await learner.waitForURL('https://checkout.stripe.test/**');
          const orderId = new URL(learner.url()).pathname.slice('/cs_test_'.length),
            record = stripe.sessions.get(orderId)!;
          expect(record.amount).toBe(2400);
          await deliver(
            isMembership
              ? invoiceEvent(orderId, record.amount, record.currency)
              : signedEvent(record, 'checkout.session.completed'),
          );
          await learner.goto(record.successUrl);
          await expect(learner.getByRole('heading', { name: t.checkout.paidTitle })).toBeVisible();
          return orderId;
        }
        const membershipOrder = await buy(membership, true);
        expect(await hasAccess(memberContext.request, courses[0])).toBe(true);
        await learner.goto('/' + locale + '/memberships');
        await learner
          .getByRole('region', { name: membership })
          .getByRole('button', { name: t.selling.cancel })
          .click();
        await expect(learner.getByRole('button', { name: t.selling.cancel })).toHaveCount(0);
        expect(await hasAccess(memberContext.request, courses[0])).toBe(true);
        await learner.screenshot({
          path: info.outputPath('membership-' + locale + '.png'),
          fullPage: true,
        });
        await deliver(subscriptionEvent(membershipOrder, 'canceled'));
        expect(await hasAccess(memberContext.request, courses[0])).toBe(false);
        const bundleOrder = await buy(bundle, false);
        for (const id of courses) expect(await hasAccess(memberContext.request, id)).toBe(true);
        await admin.goto('/' + locale + '/admin/orders/' + bundleOrder);
        await admin.getByRole('button', { name: texts[locale].orders.refund, exact: true }).click();
        const refundResponse = admin.waitForResponse(
          (r) => r.request().method() === 'POST' && r.url().endsWith('/' + bundleOrder + '/refund'),
        );
        await admin.getByRole('dialog').getByRole('button', { name: /24/ }).click();
        expect((await refundResponse).ok()).toBe(true);
        await expect(admin.getByText(t.events.admin_refund)).toBeVisible();
        for (const id of courses) expect(await hasAccess(memberContext.request, id)).toBe(false);
        await admin.getByRole('button', { name: t.document.download }).click();
        await expect(
          admin.getByRole('button', { name: new RegExp(t.document.credit) }),
        ).toBeVisible();
        await admin.screenshot({
          path: info.outputPath('order-' + locale + '.png'),
          fullPage: true,
        });
      } finally {
        await ownerContext.request.put('/api/admin/billing/grow', { data: { keys: null } });
        await ownerContext.close();
        await memberContext.close();
      }
    },
  );
}

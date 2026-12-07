/**
 * The whole product as a stranger meets it, in one language per fresh installation
 * (tests/e2e/run.sh). Everything happens in the browser through the screens; the test only
 * plays the parts of the outside world: it reads the installer's output, and it stands in for
 * Stripe (the Checkout page and the signed webhook deliveries, through the task-local double).
 */
import { test, expect, type Page } from '@playwright/test';
import { publishLegalSamples, publishStudioIllustration } from './lib/screens';
import { randomUUID } from 'node:crypto';
import { fixtureKeys, signedEvent, startStripeFixture } from '../../modules/billing/tests/stripe-fixture';
import {
  expectNoProblems,
  fill,
  fresh,
  hydrated,
  locale,
  rtl,
  saveState,
  sessionFile,
  shot,
  signIn,
  texts as t,
} from './lib/journey';

test.describe.configure({ mode: 'serial', timeout: 180_000 });

const setupUrl = process.env.E2E_SETUP_URL!;
const code = process.env.SETUP_CODE!;
const he = locale === 'he';
const owner = {
  name: he ? 'מאיה כהן' : 'Maya Cohen',
  email: 'owner-' + randomUUID().slice(0, 8) + '@example.test',
  password: randomUUID(),
};
const learner = {
  name: he ? 'נועה לוי' : 'Noa Levi',
  email: 'learner-' + randomUUID().slice(0, 8) + '@example.test',
  password: randomUUID(),
};
const school = he ? 'סטודיו חימר' : 'Clay Studio';
const course = {
  title: he ? 'יסודות הקדרות' : 'Pottery basics',
  slug: 'pottery-basics',
  description: he
    ? 'מהגוש הראשון ועד הכלי השרוף: שלושה שיעורים קצרים ובוחן מסכם.'
    : 'From the first lump of clay to a fired bowl: three short lessons and a final quiz.',
};
const section = he ? 'מתחילים' : 'Getting started';
const lessons = he ? ['ברוכים הבאים', 'מרכוז החימר', 'שריפה ראשונה'] : ['Welcome', 'Centring the clay', 'First firing'];
// Each lesson's own opening line (the review screenshots show them, so they read as real lessons).
const bodies = he
  ? ['בשיעור הזה נכיר את החימר ואת הכלים.', 'ידיים רטובות ומרפקים יציבים: מביאים את החימר למרכז האובניים.', 'ממלאים את התנור ושורפים את הכלים הראשונים.']
  : [
      'In this lesson we meet the clay and the tools.',
      'Wet hands, steady elbows: we bring the clay to the centre of the wheel.',
      'We load the kiln and fire our first pieces.',
    ];
const coupon = 'WELCOME20';

let stripe: Awaited<ReturnType<typeof startStripeFixture>>;
let admin: Page;
let visitor: Page;
let courseId = '';
let orderId = '';
let certificateUrl = '';
let quizUrl = '';

/** Move focus with Tab (or Shift+Tab) alone until it reaches the element. */
async function tabUntil(page: Page, target: ReturnType<Page['locator']>, back = false) {
  for (let i = 0; i < 60; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
  }
  throw new Error('Tab never reached ' + target);
}

test.beforeAll(async () => {
  // The app reaches this double as http://stripe-fixture:4242 (tests/e2e/run.sh).
  stripe = await startStripeFixture('0.0.0.0', 4242);
});
test.afterAll(async () => {
  await stripe?.close();
});
test.afterEach(async ({}, info) => {
  // CI keeps no traces: on failure, keep what each browser showed.
  if (info.status !== info.expectedStatus)
    for (const [name, page] of [['admin', admin], ['visitor', visitor]] as const)
      if (page && !page.isClosed()) await page.screenshot({ path: info.outputPath('failed-' + name + '.png'), fullPage: true });
  await expectNoProblems();
});

test('the installer’s setup address and code claim the school in the wizard', async ({ browser }) => {
  admin = await fresh(browser);
  const s = t.setup;
  // The installer prints the English address; a Hebrew-speaking owner switches language there.
  await admin.goto(new URL(setupUrl).pathname);
  if (he) {
    await admin.getByRole('link', { name: 'עברית' }).first().click();
    await expect(admin).toHaveURL(/\/he\/setup/);
  }
  await expect(admin.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr');
  await expect(admin.getByRole('heading', { level: 1, name: s.claim.title })).toBeVisible();
  // A wrong code is refused.
  await admin.getByLabel(s.claim.code, { exact: true }).fill('not-the-code');
  await admin.getByLabel(s.claim.name, { exact: true }).fill(owner.name);
  await admin.getByLabel(s.claim.email, { exact: true }).fill(owner.email);
  await admin.getByLabel(s.claim.password, { exact: true }).fill(owner.password);
  await admin.getByRole('button', { name: s.claim.submit }).click();
  await expect(admin.getByText(t.accounts.errors.setup_denied)).toBeVisible();
  // The printed code works.
  await admin.getByLabel(s.claim.code, { exact: true }).fill(code);
  await admin.getByRole('button', { name: s.claim.submit }).click();
  await expect(admin.getByRole('heading', { level: 1, name: s.steps.school.heading })).toBeVisible();
  await shot(admin, '01-setup-school');

  await admin.getByLabel(t.settings.branding.name, { exact: true }).fill(school);
  await admin.getByRole('button', { name: s.saveContinue }).click();
  await expect(admin.getByRole('heading', { level: 1, name: s.steps.region.heading })).toBeVisible();
  await admin.getByRole('button', { name: s.saveContinue }).click();
  await expect(admin.getByRole('heading', { level: 1, name: s.steps.signup.heading })).toBeVisible();
  await admin.getByRole('radio', { name: new RegExp(t.settings.signup.modes.open) }).click();
  await admin.getByRole('button', { name: s.saveContinue }).click();
  await expect(admin.getByRole('heading', { level: 1, name: s.steps.email.heading })).toBeVisible();
  await admin.getByRole('link', { name: s.skip }).click();

  // Payments in test mode: the Stripe test keys of the task-local double. Grow and Stripe are two
  // equal choices (Grow first for a Hebrew or shekel school); the journey picks Stripe.
  await expect(admin.getByRole('heading', { level: 1, name: s.steps.payments.heading })).toBeVisible();
  await admin.getByRole('region', { name: s.payments.stripe.name, exact: true }).getByRole('button').click();
  // The wizard names the webhook address to add in Stripe.
  await expect(admin.getByRole('group', { name: t.settings.payments.webhookUrl })).toContainText(
    new URL('/api/billing/webhook', setupUrl).href,
  );
  await admin.getByLabel(t.settings.payments.secretKey, { exact: true }).fill(fixtureKeys.secretKey);
  await admin.getByLabel(t.settings.payments.webhookSecret, { exact: true }).fill(fixtureKeys.webhookSecret);
  await shot(admin, '02-setup-payments');
  await admin.getByRole('button', { name: s.saveContinue }).click();
  await expect(admin.getByRole('heading', { level: 1, name: s.steps.google.heading })).toBeVisible();
  await admin.getByRole('link', { name: s.skip }).click();
  await expect(admin.getByRole('heading', { level: 1, name: s.steps.finish.heading })).toBeVisible();
  await shot(admin, '03-setup-finish');
  await admin.getByRole('button', { name: s.finish.submit }).click();
  await expect(admin).toHaveURL(new RegExp('/' + locale + '/admin/'));

  // The payments screen confirms the connection is in test mode and reachable.
  await admin.goto('/' + locale + '/admin/payments');
  await expect(admin.getByText(t.billing.payments.testTitle)).toBeVisible();
  await admin.getByRole('button', { name: t.billing.payments.manageStripe }).click();
  await admin.getByRole('button', { name: t.billing.payments.verify }).click();
  await expect(admin.getByText(t.billing.payments.verified)).toBeVisible();

  // Setup is closed for good.
  await admin.goto('/' + locale + '/setup');
  await expect(admin).not.toHaveURL(/\/setup/);
});

test('the owner builds and publishes a course with a quiz, a price and a coupon', async () => {
  const c = t.courses.admin;
  await admin.goto('/' + locale + '/admin/courses');
  await admin.getByRole('button', { name: c.courses.new }).first().click();
  await admin.getByLabel(c.create.name, { exact: true }).fill(course.title);
  await admin.getByLabel(c.create.slug, { exact: true }).fill(course.slug);
  await admin.getByRole('radio', { name: new Intl.DisplayNames([locale],{type:'language'}).of(locale) ?? locale, exact: true }).click();
  await admin.getByRole('button', { name: c.create.submit }).click();
  await admin.waitForURL(/\/admin\/courses\/[0-9a-f-]{36}$/);
  courseId = admin.url().split('/').pop()!;

  await admin.getByRole('tab', { name: c.editor.details }).click();
  await admin.getByRole('textbox', { name: c.editor.description }).first().fill(course.description);
  await admin.getByRole('button', { name: c.editor.saveDetails }).click();
  await expect(admin.getByText(c.editor.detailsSaved)).toBeVisible();

  await admin.getByRole('tab', { name: c.editor.curriculum }).click();
  await admin.getByPlaceholder(c.curriculum.sectionName).fill(section);
  await admin.getByRole('button', { name: c.curriculum.addSection }).click();
  for (const title of lessons) {
    await admin.getByPlaceholder(c.curriculum.lessonName).fill(title);
    await admin.getByRole('button', { name: c.curriculum.addLesson }).click();
    await expect(admin.getByRole('link', { name: title })).toBeVisible();
  }
  // Each lesson gets a paragraph; the editor saves by itself.
  for (const [index, title] of lessons.entries()) {
    await admin.getByRole('link', { name: title }).click();
    await admin.getByRole('button', { name: c.lessonEditor.addBlock }).click();
    await admin.getByRole('menuitem', { name: c.blocks.paragraph }).click();
    // The lesson's title is written on the same surface: the paragraph is the field named "Text".
    await admin.getByRole('textbox', { name: c.blocks.text, exact: true }).fill(bodies[index]);
    await expect(admin.getByText(c.lessonEditor.saved)).toBeVisible({ timeout: 20_000 });
    if (index === 0) await shot(admin, '04-lesson-editor');
    // Back to the course through its name in the editor's top bar.
    await admin.getByRole('link', { name: course.title, exact: true }).first().click();
    await admin.getByRole('tab', { name: c.editor.curriculum }).click();
  }

  await admin.getByRole('tab', { name: c.editor.quizzes }).click();
  await admin.getByRole('button', { name: c.quizzes.new }).click();
  await admin.getByLabel(c.quizzes.titleLabel, { exact: true }).fill(he ? 'בוחן מסכם' : 'Final check');
  await admin.getByLabel(c.quizzes.prompt, { exact: true }).fill(he ? 'באיזו טמפרטורה שורפים ביסקוויט?' : 'What temperature is a bisque firing?');
  await admin.getByRole('textbox', { name: fill(c.quizzes.option, { n: 1 }) }).fill('300 °C');
  await admin.getByRole('textbox', { name: fill(c.quizzes.option, { n: 2 }) }).fill('950 °C');
  await admin.getByRole('radio', { name: `${c.quizzes.correct}: ${fill(c.quizzes.option, { n: 2 })}` }).click();
  await admin.getByRole('button', { name: c.save, exact: true }).click();
  await expect(admin.getByText(c.quizzes.saved)).toBeVisible();

  await admin.getByRole('button', { name: c.editor.publish }).click();
  const publishAll = admin.getByRole('button', { name: c.editor.publishAll });
  if (await publishAll.isVisible().catch(() => false)) await publishAll.click();
  await expect(admin.getByText(c.editor.published)).toBeVisible();
  await shot(admin, '05-course-editor');

  // Price it.
  const p = t.billing.prices;
  await admin.goto('/' + locale + '/admin/prices');
  await admin.getByRole('button', { name: fill(p.editFor, { title: course.title }) }).click();
  const priceDialog = admin.getByRole('dialog');
  await priceDialog.getByRole('textbox', { name: p.amount, exact: true }).fill('120');
  await priceDialog.getByRole('combobox', { name: p.currency, exact: true }).click();
  await admin.getByRole('option', { name: he ? 'ILS' : 'USD', exact: true }).click();
  await priceDialog.getByRole('button', { name: p.save }).click();
  await expect(admin.getByText(p.saved)).toBeVisible();
  await expect(admin.getByRole('region', { name: course.title })).toContainText(p.onSale);

  // A 20% coupon for this course.
  const k = t.coupons;
  await admin.goto('/' + locale + '/admin/coupons');
  await admin.getByRole('button', { name: k.new }).click();
  const couponDialog = admin.getByRole('dialog');
  await couponDialog.getByRole('textbox', { name: k.code, exact: true }).fill(coupon);
  await couponDialog.getByRole('spinbutton', { name: k.percentValue }).fill('20');
  await couponDialog.getByRole('combobox', { name: k.course, exact: true }).click();
  await admin.getByRole('option', { name: course.title, exact: true }).click();
  await couponDialog.getByRole('button', { name: k.create }).click();
  await expect(admin.getByText(fill(k.created, { code: coupon }))).toBeVisible();
  await shot(admin, '06-coupons');
});

test('a visitor finds the course, signs up and buys it with the coupon', async ({ browser }) => {
  visitor = await fresh(browser);
  let checkoutUrl = '';
  await visitor.route('https://checkout.stripe.test/**', (route) => {
    checkoutUrl = route.request().url();
    return route.fulfill({ contentType: 'text/html', body: '<title>Stripe Checkout</title>' });
  });
  await visitor.goto('/' + locale);
  await expect(visitor.getByRole('link', { name: school }).first()).toBeVisible();
  await expect(visitor.getByRole('link', { name: course.title }).first()).toBeVisible();
  await shot(visitor, '07-home');
  await visitor.getByRole('link', { name: course.title }).first().click();
  await expect(visitor.getByRole('heading', { level: 1, name: course.title })).toBeVisible();
  const purchase = visitor.locator('[data-slot=purchase]:visible');
  await expect(purchase).toContainText(/120/);
  await shot(visitor, '08-course-page');

  // No account yet: sign-in offers to create one, and the visitor comes back to the course.
  await purchase.getByRole('link', { name: t.billing.slot.signInToBuy }).click();
  await visitor.getByRole('link', { name: t.accounts.signIn.createAccount }).click();
  await visitor.waitForURL(/\/register\?next=/);
  await hydrated(visitor);
  await visitor.getByLabel(t.accounts.register.name, { exact: true }).fill(learner.name);
  await visitor.getByLabel(t.accounts.register.email, { exact: true }).fill(learner.email);
  await visitor.getByLabel(t.accounts.register.password, { exact: true }).fill(learner.password);
  await visitor.getByRole('button', { name: t.accounts.register.submit }).click();
  await expect(visitor).toHaveURL(new RegExp('/' + locale + '/courses/' + course.slug + '$'));
  await expect(visitor.getByRole('button', { name: t.core.frame.account })).toBeVisible();

  await purchase.getByRole('button', { name: t.billing.slot.haveCoupon }).click();
  await purchase.getByLabel(t.billing.slot.coupon, { exact: true }).fill(coupon.toLowerCase());
  await purchase.getByRole('button', { name: t.billing.slot.apply }).click();
  await expect(purchase).toContainText(fill(t.billing.slot.applied, { code: coupon }));
  await expect(purchase).toContainText(/96/);
  await expect(purchase).toContainText(t.billing.slot.testMode);
  await shot(visitor, '09-purchase-coupon');
  await purchase.getByRole('button', { name: t.billing.slot.buy }).click();
  await expect.poll(() => checkoutUrl).toContain('cs_test_');

  // Stripe: the buyer pays on Checkout, Stripe notifies the school and sends the buyer back.
  orderId = checkoutUrl.split('cs_test_')[1]!;
  const record = stripe.sessions.get(orderId)!;
  expect(record.amount).toBe(9600);
  const completed = signedEvent(record, 'checkout.session.completed');
  const delivered = await visitor.request.post('/api/billing/webhook', {
    headers: { 'content-type': 'application/json', 'stripe-signature': completed.signature },
    data: completed.payload,
  });
  expect(delivered.ok()).toBe(true);
  await visitor.goto(record.successUrl);
  await expect(visitor.getByRole('heading', { level: 1, name: t.billing.checkout.paidTitle })).toBeVisible();
  await shot(visitor, '10-paid');
  await visitor.getByRole('link', { name: t.billing.checkout.open }).click();
  await expect(visitor.getByRole('heading', { level: 1, name: course.title })).toBeVisible();
});

test('the learner studies every lesson, passes the final quiz and receives the certificate', async () => {
  const c = t.courses;
  // The course page now shows the learner's progress and where to start.
  await expect(visitor.getByText(fill(c.mine.progress, { done: 0, total: lessons.length })).filter({ visible: true })).toBeVisible();
  await visitor.getByRole('link', { name: c.mine.start, exact: true }).filter({ visible: true }).first().click();
  await expect(visitor.getByRole('heading', { level: 1, name: lessons[0] })).toBeVisible();
  await expect(visitor.getByText(bodies[0])).toBeVisible();
  await shot(visitor, '11-lesson');
  for (const next of lessons.slice(1)) {
    // A click before the page has hydrated does nothing; a person would simply click again.
    await expect(async () => {
      await visitor.getByRole('button', { name: c.lesson.completeNext }).click();
      await expect(visitor.getByRole('heading', { level: 1, name: next })).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 30_000 });
  }
  const [last] = await Promise.all([
    visitor.waitForResponse(
      (r) => /\/api\/courses\/lessons\/[^/]+\/progress$/.test(new URL(r.url()).pathname) && r.request().postDataJSON()?.complete === true,
    ),
    visitor.getByRole('button', { name: c.lesson.complete }).click(),
  ]);
  expect(await last.json()).toMatchObject({ completed: true, course: { completedLessons: lessons.length } });

  await visitor.goto('/' + locale + '/dashboard');
  await visitor.getByRole('link', { name: c.mine.takeFinalQuiz }).click();
  quizUrl = new URL(visitor.url()).pathname;
  // Answered with the keyboard only. A wrong answer fails; the second attempt passes.
  await tabUntil(visitor, visitor.getByRole('radio', { name: '300 °C' }));
  await visitor.keyboard.press('Space');
  await tabUntil(visitor, visitor.getByRole('button', { name: c.quiz.submit }));
  await visitor.keyboard.press('Enter');
  await expect(visitor.getByText(fill(c.quiz.failed, { score: 0, mark: 70 }))).toBeVisible();
  await tabUntil(visitor, visitor.getByRole('button', { name: c.quiz.retry }), true);
  await visitor.keyboard.press('Enter');
  await tabUntil(visitor, visitor.getByRole('radio', { name: '300 °C' }));
  await visitor.keyboard.press('ArrowDown');
  await expect(visitor.getByRole('radio', { name: '950 °C' })).toBeChecked();
  await tabUntil(visitor, visitor.getByRole('button', { name: c.quiz.submit }));
  await visitor.keyboard.press('Enter');
  await expect(visitor.getByText(fill(c.quiz.passed, { score: 100 }))).toBeVisible();
  await expect(visitor.getByText(c.lesson.courseDone)).toBeVisible();
  await shot(visitor, '12-quiz-passed');

  await visitor.goto('/' + locale + '/certificates');
  await expect(visitor.getByText(course.title).first()).toBeVisible();
  const download = visitor.getByRole('link', { name: c.certificates.download });
  const pdf = await visitor.request.get((await download.getAttribute('href'))!);
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
  await shot(visitor, '13-certificates');
  await visitor.getByRole('link', { name: c.certificates.verify }).click();
  await expect(visitor.getByText(c.verifyPage.valid)).toBeVisible();
  certificateUrl = new URL(visitor.url()).pathname;
});

test('the learner’s header, account and catalogue show what is theirs', async () => {
  const c = t.courses;
  const selling = t.billing.selling;
  // The purchase and the certificate each left a notification: the bell counts them.
  await visitor.goto('/' + locale + '/dashboard');
  await hydrated(visitor);
  const bell = visitor.getByRole('banner').getByRole('button', { name: c.nav.notifications });
  await expect(bell.locator('[data-slot=bell-count]')).toHaveText(/^[1-9]$/);
  const named = await bell.getAttribute('aria-label');
  expect(named).not.toBe(c.nav.notifications);
  expect(named?.startsWith(c.nav.notifications)).toBe(true);
  // From the keyboard it opens the newest notifications and the way to all of them; Escape
  // closes it and gives the focus back to the bell.
  await bell.focus();
  await visitor.keyboard.press('Enter');
  const latest = visitor.getByRole('dialog', { name: t.core.frame.bellLatest });
  await expect(latest.getByRole('link', { name: course.title }).first()).toBeVisible();
  await expect(latest.getByRole('link', { name: t.core.frame.bellSeeAll })).toHaveAttribute('href', `/${locale}/notifications`);
  await shot(visitor, '13b-bell');
  await visitor.keyboard.press('Escape');
  await expect(latest).toHaveCount(0);
  await expect(bell).toBeFocused();

  // The school has not opened its affiliate programme (the default): no place for it in the
  // account menu or the account pages' places, and its page says it is closed.
  await visitor.getByRole('button', { name: t.core.frame.account }).click();
  await expect(visitor.getByRole('menuitem', { name: t.core.frame.profile })).toBeVisible();
  await expect(visitor.getByRole('menuitem', { name: selling.myAffiliate })).toHaveCount(0);
  await visitor.keyboard.press('Escape');
  await visitor.goto('/' + locale + '/memberships');
  await expect(visitor.locator(`a[href="/${locale}/memberships"]`).first()).toBeVisible();
  await expect(visitor.locator(`a[href="/${locale}/affiliates"]`)).toHaveCount(0);
  await visitor.goto('/' + locale + '/affiliates');
  await expect(visitor.getByRole('heading', { level: 2, name: selling.disabled })).toBeVisible();

  // The course is theirs: the catalogue card says so instead of showing its price, and the
  // course page offers no purchase.
  await visitor.goto('/' + locale + '/courses');
  const card = visitor.getByRole('listitem').filter({ has: visitor.getByRole('link', { name: course.title }) });
  // One course is a wide feature: its mark sits under the title or at the card's end by width.
  await expect(card.locator('[data-slot=owned]:visible')).toHaveText(c.mine.done);
  await expect(card).not.toContainText('120');
  await shot(visitor, '13c-catalogue-owned');
  await card.getByRole('link', { name: course.title }).click();
  await expect(visitor.getByRole('heading', { level: 1, name: course.title })).toBeVisible();
  await expect(visitor.locator('[data-slot=owned]:visible')).toHaveText(c.catalogue.owned);
  await expect(visitor.locator('[data-slot=purchase]:visible')).toHaveCount(0);

  // Reading them clears the bell. On the notifications page the bell is the link that marks it.
  await visitor.getByRole('banner').getByRole('button', { name: c.nav.notifications }).click();
  await visitor.getByRole('dialog', { name: t.core.frame.bellLatest }).getByRole('link', { name: t.core.frame.bellSeeAll }).click();
  await visitor.waitForURL(`**/${locale}/notifications`);
  await hydrated(visitor);
  await visitor.getByRole('button', { name: c.notifications.markAllRead }).click();
  const cleared = visitor.getByRole('banner').locator(`a[href="/${locale}/notifications"]`);
  await expect(cleared.locator('[data-slot=bell-count]')).toHaveCount(0);
  await expect(cleared).toHaveAttribute('aria-label', c.nav.notifications);
});

test('the owner refunds the order and the learner loses access', async () => {
  const o = t.orders;
  await admin.goto('/' + locale + '/admin/orders');
  const row = admin.getByRole('row', { name: new RegExp(learner.email) });
  await expect(row).toContainText(coupon);
  await expect(row).toContainText(t.billing.status.paid);
  await shot(admin, '14-orders');
  await row.getByRole('link').first().click();
  await admin.getByRole('button', { name: o.refund }).click();
  await admin.getByRole('dialog').getByRole('button', { name: /96/ }).click();
  await expect(admin.getByText(o.refunded)).toBeVisible();
  await shot(admin, '15-refunded');

  // The learner's lessons are closed again and the course is for sale once more.
  await visitor.goto('/' + locale + '/my-courses');
  await expect(visitor.getByRole('link', { name: course.title })).toHaveCount(0);
  await visitor.goto('/' + locale + '/courses/' + course.slug);
  await expect(visitor.locator('[data-slot=purchase]:visible')).toBeVisible();
  await expect(visitor.getByRole('link', { name: lessons[1] })).toHaveCount(0);
  await shot(visitor, '16-after-refund');

  // The keyboard, accessibility and load-time suites reuse these sessions instead of signing in again.
  await admin.context().storageState({ path: sessionFile('owner') });
  await visitor.context().storageState({ path: sessionFile('learner') });
  saveState({
    locale,
    owner: { email: owner.email, password: owner.password },
    learner: { email: learner.email, password: learner.password },
    course: { id: courseId, slug: course.slug, title: course.title },
    lessons,
    quizUrl,
    orderId,
    certificateUrl,
  });

  // Verify the unpublished view before filling the reading pages for the dependent suites.
  const pages = ['terms', 'privacy', 'accessibility'] as const;
  for (const page of pages) {
    await visitor.goto('/' + locale + '/' + page);
    await expect(visitor.getByText(t.settings.legalPages.emptyText)).toBeVisible();
  }

  await publishLegalSamples(admin.request);
  await publishStudioIllustration(admin.request, courseId);
  for (const page of pages) {
    await visitor.goto('/' + locale + '/' + page);
    const article = visitor.getByRole('article');
    await expect(article).toHaveAttribute('lang', locale);
    await expect(article.getByRole('heading').first()).toContainText(he ? 'דוגמה' : 'Sample');
    await expect(article.getByRole('listitem')).toHaveCount(2);
  }
});

test('signing in again later lands the learner where they asked to go', async ({ browser }) => {
  const page = await fresh(browser);
  await signIn(page, learner.email, learner.password, '/' + locale + '/certificates');
  await expect(page).toHaveURL(new RegExp('/' + locale + '/certificates$'));
  await expect(page.getByText(course.title).first()).toBeVisible();
});

test('a locked-out learner finds the support contact the owner set', async ({ browser }) => {
  const stranger = await fresh(browser);
  const forgot = t.accounts.forgot;
  // This school has no e-mail: without a contact the page says so in today's words.
  await stranger.goto('/' + locale + '/forgot-password');
  await expect(stranger.getByRole('heading', { level: 1, name: forgot.noMail })).toBeVisible();
  await expect(stranger.getByRole('link', { name: forgot.contactSchool })).toHaveCount(0);

  await admin.goto('/' + locale + '/admin/settings?section=support');
  await admin.getByLabel(t.settings.support.email, { exact: true }).fill('help@example.test');
  await admin.getByLabel(t.settings.support.url, { exact: true }).fill('https://example.test/help');
  await admin.getByRole('button', { name: t.settings.ui.save }).click();
  await expect(admin.getByText(t.settings.ui.saved)).toBeVisible();
  await shot(admin, '20-settings-support');

  await stranger.goto('/' + locale + '/forgot-password');
  await expect(stranger.getByRole('heading', { level: 1, name: forgot.askSchool })).toBeVisible();
  await expect(stranger.getByRole('link', { name: forgot.contactSchool })).toHaveAttribute('href', 'mailto:help@example.test');
  await expect(stranger.getByRole('link', { name: forgot.helpPage })).toHaveAttribute('href', 'https://example.test/help');
  await shot(stranger, '21-forgot-support');
  await stranger.goto('/' + locale + '/reset-password');
  await expect(stranger.getByRole('heading', { level: 1, name: t.accounts.reset.missing })).toBeVisible();
  await expect(stranger.getByRole('link', { name: forgot.contactSchool })).toHaveAttribute('href', 'mailto:help@example.test');
  await expect(stranger.getByRole('link', { name: t.accounts.reset.newLink })).toHaveCount(0);
  await stranger.goto('/' + locale + '/sign-in');
  await expect(stranger.getByText(t.accounts.signIn.trouble)).toBeVisible();
  await expect(stranger.getByRole('link', { name: forgot.contactSchool })).toHaveAttribute('href', 'mailto:help@example.test');
  await stranger.context().close();
});

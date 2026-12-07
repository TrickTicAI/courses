import { test, expect, type Browser, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import accountsEn from '../../modules/accounts/messages/en.json' with { type: 'json' };
import accountsHe from '../../modules/accounts/messages/he.json' with { type: 'json' };
import setupEn from '../../modules/setup/messages/en.json' with { type: 'json' };
import setupHe from '../../modules/setup/messages/he.json' with { type: 'json' };
import settingsEn from '../../modules/settings/messages/en.json' with { type: 'json' };
import settingsHe from '../../modules/settings/messages/he.json' with { type: 'json' };
import sampleEn from '../../modules/sample/messages/en.json' with { type: 'json' };
import coreEn from '../../platform/i18n/messages/en.json' with { type: 'json' };
import coreHe from '../../platform/i18n/messages/he.json' with { type: 'json' };

// One fresh installation, walked through in order: claim, configure, invite, join.
const t = {
  en: { accounts: accountsEn, setup: setupEn, settings: settingsEn, core: coreEn },
  he: { accounts: accountsHe, setup: setupHe, settings: settingsHe, core: coreHe },
};
const code = process.env.SETUP_CODE;
// CI names the owner so later feature journeys can sign in as them; locally it is random.
const owner = {
  name: 'Maya Owner',
  email: process.env.E2E_OWNER_EMAIL || `owner-${randomUUID()}@example.test`,
  password: process.env.E2E_OWNER_PASSWORD || randomUUID(),
};
const shot = (page: Page, name: string) =>
  page.screenshot({ path: test.info().outputPath(name + '.png'), fullPage: true });

// Joining can wait out the sign-in rate limit (see arriveSignedIn).
test.describe.configure({ mode: 'serial', timeout: 120_000 });
let ownerPage: Page;

// Any server error or uncaught page error fails the journey, even when the page recovers.
const problems: string[] = [];
async function fresh(browser: Browser) {
  const page = await (await browser.newContext()).newPage();
  page.on('pageerror', (error) => problems.push('page error: ' + error.message));
  page.on('response', (response) => {
    if (response.status() >= 500) problems.push(response.status() + ' ' + response.url());
  });
  return page;
}
/**
 * After joining, the app signs the new account in. Every browser here shares one address, so
 * Better Auth's sign-in limit (3 per 10 s per address) can send it to the sign-in page instead:
 * then sign in there until the limit's window has passed.
 */
async function arriveSignedIn(page: Page, locale: 'en' | 'he', email: string, password: string) {
  const m = t[locale];
  await expect(page).toHaveURL(new RegExp(`/${locale}(/sign-in\\?joined=1)?$`));
  if (page.url().includes('/sign-in')) {
    await expect(page.getByText(m.accounts.signIn.joined)).toBeVisible();
    await expect(async () => {
      await page.getByLabel(m.accounts.signIn.email, { exact: true }).fill(email);
      await page.getByLabel(m.accounts.signIn.password, { exact: true }).fill(password);
      await page.getByRole('button', { name: m.accounts.signIn.submit }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}$`), { timeout: 2000 });
    }).toPass({ timeout: 30000 });
  }
  await expect(page.getByRole('button', { name: m.core.frame.account })).toBeVisible();
}
test.afterEach(() => {
  expect(problems.splice(0)).toEqual([]);
});

test('the setup wizard requires the one-time code and claims the school', async ({ browser }) => {
  test.skip(!code, 'SETUP_CODE is not set for this stack');
  const page = await fresh(browser);
  // Hebrew: a wrong code is refused, in Hebrew, right to left.
  await page.goto('/he/setup');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1, name: setupHe.claim.title })).toBeVisible();
  await page.getByLabel(setupHe.claim.code, { exact: true }).fill('not-the-code');
  await page.getByLabel(setupHe.claim.name, { exact: true }).fill(owner.name);
  await page.getByLabel(setupHe.claim.email, { exact: true }).fill(owner.email);
  await page.getByLabel(setupHe.claim.password, { exact: true }).fill(owner.password);
  await page.getByRole('button', { name: setupHe.claim.submit }).click();
  await expect(page.getByText(accountsHe.errors.setup_denied)).toBeVisible();
  await shot(page, 'setup-claim-he');

  // English: the right code creates the owner and signs them in.
  await page.goto('/en/setup');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await page.getByLabel(setupEn.claim.code, { exact: true }).fill(code!);
  await page.getByLabel(setupEn.claim.name, { exact: true }).fill(owner.name);
  await page.getByLabel(setupEn.claim.email, { exact: true }).fill(owner.email);
  await page.getByLabel(setupEn.claim.password, { exact: true }).fill(owner.password);
  await page.getByRole('button', { name: setupEn.claim.submit }).click();
  await expect(page.getByRole('heading', { level: 1, name: setupEn.steps.school.heading })).toBeVisible();

  // Name and colour, then move on.
  await page.getByLabel(settingsEn.branding.name, { exact: true }).fill('Clay Studio');
  await page.getByRole('button', { name: '#be185d' }).click();
  await shot(page, 'setup-school-en');
  await page.getByRole('button', { name: setupEn.saveContinue }).click();
  await expect(page.getByRole('heading', { level: 1, name: setupEn.steps.region.heading })).toBeVisible();

  // The rest of the wizard in Hebrew: the owner's session carries over.
  await page.goto('/he/setup?step=region');
  await expect(page.getByRole('heading', { level: 1, name: setupHe.steps.region.heading })).toBeVisible();
  await page.getByRole('button', { name: setupHe.saveContinue }).click();
  await expect(page.getByRole('heading', { level: 1, name: setupHe.steps.signup.heading })).toBeVisible();
  await page.getByRole('radio', { name: new RegExp(settingsHe.signup.modes.invitation) }).click();
  await page.getByRole('button', { name: setupHe.saveContinue }).click();
  // E-mail: not configured is said plainly. In the wizard the test send saves the typed server
  // first, so with an empty form it only points at the missing fields and stays on the step.
  await expect(page.getByRole('heading', { level: 1, name: setupHe.steps.email.heading })).toBeVisible();
  await expect(page.getByText(settingsHe.email.missing)).toBeVisible();
  await page.getByRole('button', { name: settingsHe.email.sendTest }).click();
  await expect(page.getByRole('textbox', { name: settingsHe.email.host })).toBeFocused();
  await expect(page.getByRole('heading', { level: 1, name: setupHe.steps.email.heading })).toBeVisible();
  await shot(page, 'setup-email-he');
  await page.getByRole('link', { name: setupHe.skip }).click();
  await expect(page.getByRole('heading', { level: 1, name: setupHe.steps.payments.heading })).toBeVisible();
  await page.getByRole('link', { name: setupHe.skip }).click();
  await expect(page.getByRole('heading', { level: 1, name: setupHe.steps.google.heading })).toBeVisible();
  await page.getByRole('link', { name: setupHe.skip }).click();
  await expect(page.getByRole('heading', { level: 1, name: setupHe.steps.finish.heading })).toBeVisible();
  await shot(page, 'setup-finish-he');
  await page.getByRole('button', { name: setupHe.finish.submit }).click();
  await expect(page).toHaveURL(/\/he\/admin\/courses$/);

  // Locked for good: the page sends visitors home and the API refuses another claim.
  await page.goto('/en/setup');
  await expect(page).toHaveURL(/\/en$/);
  const again = await page.request.post('/api/setup/claim', {
    data: { code, name: 'Intruder', email: 'intruder@example.test', password: randomUUID() },
  });
  expect(again.status()).toBe(403);
  ownerPage = page;
});

for (const locale of ['en', 'he'] as const) {
  test(`the owner invites a learner by link and the learner joins (${locale})`, async ({ browser }) => {
    test.skip(!ownerPage, 'needs the claimed installation');
    const m = t[locale];
    const page = ownerPage;
    await page.goto(`/${locale}/admin/users`);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.getByRole('heading', { level: 1, name: m.accounts.users.title })).toBeVisible();
    await page.getByRole('button', { name: m.accounts.invite.open }).click();
    await page.getByRole('button', { name: m.accounts.invite.create }).click();
    // No mail provider: the invitation says nothing was sent and offers the link.
    await expect(page.getByText(m.accounts.invite.linkOnly)).toBeVisible();
    const link = await page.getByLabel(m.accounts.invite.link, { exact: true }).inputValue();
    expect(link).toContain(`/${locale}/register?code=`);
    await shot(page, 'invite-' + locale);
    await page.getByRole('button', { name: m.accounts.invite.done }).click();

    const learner = await fresh(browser);
    const email = `learner-${locale}-${randomUUID()}@example.test`;
    await learner.goto(new URL(link).pathname + new URL(link).search);
    await expect(learner.getByRole('heading', { level: 1, name: m.accounts.register.titleInvited })).toBeVisible();
    await learner.getByLabel(m.accounts.register.name, { exact: true }).fill(locale === 'he' ? 'דנה לוי' : 'Dana Levi');
    await learner.getByLabel(m.accounts.register.email, { exact: true }).fill(email);
    const password = randomUUID();
    await learner.getByLabel(m.accounts.register.password, { exact: true }).fill(password);
    await shot(learner, 'register-invited-' + locale);
    await learner.getByRole('button', { name: m.accounts.register.submit }).click();
    await arriveSignedIn(learner, locale, email, password);
    await learner.goto(`/${locale}/profile`);
    await expect(learner.getByRole('heading', { level: 1, name: m.accounts.profile.title })).toBeVisible();
    await shot(learner, 'profile-' + locale);
    // The chosen theme sticks across page loads.
    await learner.getByRole('radio', { name: m.accounts.profile.themes.dark, exact: true }).click();
    await learner.getByRole('button', { name: m.accounts.profile.save }).click();
    await expect(learner.getByText(m.accounts.profile.saved)).toBeVisible();
    await learner.reload();
    await expect(learner.locator('html')).toHaveAttribute('data-theme', 'dark');
    // A learner cannot open the admin area.
    await learner.goto(`/${locale}/admin/users`);
    await expect(learner.getByRole('heading', { level: 1, name: m.core.frame.forbiddenTitle })).toBeVisible();
    expect((await learner.request.get('/api/admin/accounts/users')).status()).toBe(403);

    await page.reload();
    await page.getByRole('searchbox', { name: m.accounts.users.search }).fill(email);
    // The list keeps only the match, and it opens beside it.
    await expect(page.getByRole('link', { name: new RegExp(owner.email) })).toHaveCount(0);
    await expect(page.getByRole('link', { name: new RegExp(email) })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: locale === 'he' ? 'דנה לוי' : 'Dana Levi' })).toBeVisible();
    await shot(page, 'people-' + locale);
  });
}

test('sign-up follows the owner policy in both languages', async ({ browser }) => {
  test.skip(!ownerPage, 'needs the claimed installation');
  // Invitation only: no self sign-up, a made-up code is refused.
  const visitor = await fresh(browser);
  await visitor.goto('/en/register');
  await visitor.getByLabel(accountsEn.register.code, { exact: true }).fill('made-up');
  await visitor.getByLabel(accountsEn.register.name, { exact: true }).fill('Walk In');
  await visitor.getByLabel(accountsEn.register.email, { exact: true }).fill(`walk-${randomUUID()}@example.test`);
  await visitor.getByLabel(accountsEn.register.password, { exact: true }).fill(randomUUID());
  await visitor.getByRole('button', { name: accountsEn.register.submit }).click();
  await expect(visitor.getByText(accountsEn.errors.invalid_code)).toBeVisible();

  // The owner opens sign-up in the settings, in Hebrew.
  await ownerPage.goto('/he/admin/settings?section=signup');
  await ownerPage.getByRole('radio', { name: new RegExp(settingsHe.signup.modes.open) }).click();
  await ownerPage.getByRole('button', { name: settingsHe.ui.save }).click();
  await expect(ownerPage.getByText(settingsHe.ui.saved)).toBeVisible();
  await shot(ownerPage, 'settings-signup-he');

  // Anyone can now join, without a code, and no Google button appears.
  await visitor.goto('/he/register');
  await expect(visitor.getByLabel(accountsHe.register.code, { exact: true })).toHaveCount(0);
  await expect(visitor.getByRole('button', { name: accountsHe.register.google })).toHaveCount(0);
  const joiner = { email: `open-${randomUUID()}@example.test`, password: randomUUID() };
  await visitor.getByLabel(accountsHe.register.name, { exact: true }).fill('נועה כהן');
  await visitor.getByLabel(accountsHe.register.email, { exact: true }).fill(joiner.email);
  await visitor.getByLabel(accountsHe.register.password, { exact: true }).fill(joiner.password);
  await visitor.getByRole('button', { name: accountsHe.register.submit }).click();
  await arriveSignedIn(visitor, 'he', joiner.email, joiner.password);

  // The owner writes the Hebrew terms; the public page shows them, formatted.
  await ownerPage.goto('/he/admin/settings?section=legal');
  // The editor's code loads after the page; a click before it is interactive opens nothing.
  await expect(async () => {
    await ownerPage.getByRole('combobox', { name: settingsHe.legal.language }).click();
    await ownerPage.getByRole('option', { name: accountsHe.languages.he }).click({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  const editor = ownerPage.getByRole('textbox', { name: settingsHe.legal.editor.replace('{page}', settingsHe.legal.pages.terms) });
  await editor.click();
  await ownerPage.getByRole('button', { name: settingsHe.legal.bold }).click();
  await editor.pressSequentially('תנאים חשובים');
  await ownerPage.getByRole('button', { name: settingsHe.legal.save }).click();
  await expect(ownerPage.getByText(settingsHe.ui.saved)).toBeVisible();
  await visitor.goto('/he/terms');
  await expect(visitor.locator('main strong', { hasText: 'תנאים חשובים' })).toBeVisible();

  // Without e-mail, password reset explains instead of pretending to send.
  const other = await fresh(browser);
  await other.goto('/en/forgot-password');
  await expect(other.getByText(accountsEn.forgot.noMail)).toBeVisible();
  await other.goto('/en/sign-in');
  await expect(other.getByRole('button', { name: accountsEn.signIn.google })).toHaveCount(0);

  // Google appears once the owner configures it in the browser and starts Google's consent screen.
  await ownerPage.goto('/en/admin/settings?section=google');
  await ownerPage.getByLabel(settingsEn.google.clientId, { exact: true }).fill('test-client.apps.googleusercontent.com');
  await ownerPage.getByLabel(settingsEn.google.clientSecret, { exact: true }).fill('test-secret');
  await ownerPage.getByRole('button', { name: settingsEn.ui.save }).click();
  // The Google part's panel says whether it is connected, beside its title.
  const googleTile = (state: string) =>
    ownerPage.getByRole('region', { name: settingsEn.google.title }).getByText(state, { exact: true });
  await expect(googleTile(settingsEn.ui.connected)).toBeVisible();
  const google = await fresh(browser);
  await google.route('https://accounts.google.com/**', (route) => route.fulfill({ body: 'consent' }));
  await google.goto('/en/sign-in');
  const consent = google.waitForRequest((r) => r.url().startsWith('https://accounts.google.com/'));
  await google.getByRole('button', { name: accountsEn.signIn.google }).click();
  expect(new URL((await consent).url()).searchParams.get('client_id')).toBe('test-client.apps.googleusercontent.com');
  await ownerPage.getByRole('button', { name: settingsEn.google.disconnect }).click();
  await expect(googleTile(settingsEn.ui.notConnected)).toBeVisible();

  // The sample module is a developer template: not in the school's header, and hidden from learners.
  await other.goto('/en');
  await expect(other.getByRole('link', { name: sampleEn.title })).toHaveCount(0);
  expect((await other.goto('/en/sample'))?.status()).toBe(404);
});

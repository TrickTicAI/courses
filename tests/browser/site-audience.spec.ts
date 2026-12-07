import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { SMTPServer } from 'smtp-server';
import enPages from '../../modules/pages/messages/en.json' with { type: 'json' };
import hePages from '../../modules/pages/messages/he.json' with { type: 'json' };
import enBroadcast from '../../modules/broadcasts/messages/en.json' with { type: 'json' };
import heBroadcast from '../../modules/broadcasts/messages/he.json' with { type: 'json' };
import enAccounts from '../../modules/accounts/messages/en.json' with { type: 'json' };
import heAccounts from '../../modules/accounts/messages/he.json' with { type: 'json' };
import { totp } from './totp';

const school = process.env.APP_URL!;
const ownerEmail = process.env.E2E_OWNER_EMAIL!;
const password = process.env.E2E_OWNER_PASSWORD!;
test.use({ actionTimeout: 20000, navigationTimeout: 45000 });
test.describe.configure({ timeout: 180000 });
const locales = {
  en: { p: enPages, b: enBroadcast, a: enAccounts },
  he: { p: hePages, b: heBroadcast, a: heAccounts },
};
const hydrated = async (page: Page) =>
  expect(page.locator('html[data-hydrated]')).toBeAttached({ timeout: 45000 });
const screenshot = (page: Page, name: string) =>
  page.screenshot({ path: test.info().outputPath(name + '.png'), fullPage: true });
async function signIn(request: APIRequestContext, email: string, password: string, locale: string) {
  await expect(async () => {
    const response = await request.post('/api/accounts/sign-in', {
      data: { email, password, locale },
    });
    expect(response.status()).toBe(200);
  }).toPass({ timeout: 45000 });
}
async function patch(request: APIRequestContext, section: string, value: unknown) {
  const r = await request.patch('/api/admin/settings', { data: { section, value } });
  expect(r.ok(), await r.text()).toBe(true);
}
test.beforeAll(async ({ request }) => {
  expect(ownerEmail).toMatch(/\.test$/);
  const status = await (await request.get('/api/setup/status')).json();
  if (status.state === 'unclaimed') {
    const r = await request.post('/api/setup/claim', {
      data: { code: process.env.SETUP_CODE, name: 'School Owner', email: ownerEmail, password },
    });
    expect(r.status(), await r.text()).toBe(201);
  }
  if (status.state !== 'completed') {
    await signIn(request, ownerEmail, password, 'en');
    expect((await request.post('/api/setup/complete', { data: {} })).ok()).toBe(true);
  }
});

for (const locale of ['en', 'he'] as const) {
  const { p, b, a } = locales[locale],
    s = a.security;
  test(
    'publish, deliver a course broadcast, and sign in with passkey and authenticator in ' + locale,
    async ({ page, browser }) => {
      const owner = page.context().request,
        slug = 'studio-' + randomUUID().slice(0, 8);
      const title = locale === 'he' ? 'סדנת הצילום' : 'Photography studio';
      const heading = locale === 'he' ? 'אור טבעי' : 'Natural light';
      const body =
        locale === 'he' ? 'נתרגל צילום באור חלון.' : 'We will practise portraits in window light.';
      const subject = title + ' · ' + slug;
      await signIn(owner, ownerEmail, password, locale);
      const config = await (await owner.get('/api/admin/settings')).json();
      expect(config.smtp).toBeNull();
      if (!config.region.languages.includes(locale))
        await patch(owner, 'region', {
          ...config.region,
          languages: [...config.region.languages, locale],
        });
      const learner = await browser.newContext(),
        visitor = await browser.newContext();
      const email = slug + '@example.test',
        learnerPassword = randomUUID();
      const received: string[] = [];
      const smtp = new SMTPServer({
        secure: true,
        cert: readFileSync(process.env.TC_SMTP_CERT!),
        key: readFileSync(process.env.TC_SMTP_KEY!),
        disabledCommands: ['AUTH'],
        onRcptTo(address, _session, done) {
          done(
            [ownerEmail, email].includes(address.address)
              ? undefined
              : Object.assign(Error('Unknown test mailbox'), { responseCode: 550 }),
          );
        },
        onData(stream, session, done) {
          stream.resume();
          stream.on('end', () => {
            received.push(...session.envelope.rcptTo.map((r) => r.address));
            done();
          });
        },
      });
      await new Promise<void>((done) =>
        smtp.listen(0, process.env.TC_SMTP_BIND ?? '127.0.0.1', done),
      );
      try {
        await page.goto('/' + locale + '/admin/pages?new=1');
        await hydrated(page);
        await page.getByLabel(p.slug, { exact: true }).fill(slug);
        await page.getByLabel(p.name, { exact: true }).fill(title);
        await page.getByLabel(p.meta, { exact: true }).fill(title);
        await page.getByLabel(p.summary, { exact: true }).fill(body);
        await page.getByRole('button', { name: p.add, exact: true }).click();
        await page.getByRole('menuitem', { name: p.kind.text, exact: true }).click();
        await page.getByLabel(p.heading, { exact: true }).fill(heading);
        await page.getByRole('textbox', { name: p.text, exact: true }).fill(body);
        await page.getByRole('button', { name: p.save, exact: true }).click();
        await expect(page).toHaveURL(new RegExp('page=' + slug));
        await page.getByRole('button', { name: p.preview, exact: true }).click();
        await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
        await screenshot(page, 'page-builder-' + locale);
        // The whole-page preview is a dialog; close it to get back to the editor's buttons.
        await page.keyboard.press('Escape');
        await expect(page.locator('[data-slot=dialog-content]')).toBeHidden();
        await page.getByRole('button', { name: p.publish, exact: true }).click();
        await expect(page.getByText(p.published, { exact: true })).toBeVisible();
        const published = await visitor.newPage();
        await published.goto('/' + locale + '/p/' + slug);
        await expect(published.getByRole('heading', { name: title, level: 1 })).toBeVisible();
        await expect(published.getByText(body, { exact: true })).toBeVisible();
        await expect(published.locator('link[rel=canonical]')).toHaveAttribute(
          'href',
          school + '/' + locale + '/p/' + slug,
        );

        const cr = await owner.post('/api/admin/courses', {
          data: {
            slug,
            status: 'published',
            defaultLocale: locale,
            coverId: null,
            translations: { [locale]: { title: subject, description: body } },
            sections: [
              {
                id: randomUUID(),
                status: 'published',
                titles: { [locale]: heading },
                lessons: [
                  {
                    id: randomUUID(),
                    status: 'published',
                    preview: true,
                    translations: {
                      [locale]: { title: heading, blocks: [{ type: 'paragraph', text: body }] },
                    },
                  },
                ],
              },
            ],
          },
        });
        expect(cr.ok(), await cr.text()).toBe(true);
        const { id: courseId } = await cr.json();
        await published.goto('/' + locale + '/courses/' + slug);
        const structured = JSON.parse(
          (await published.locator('script[type="application/ld+json"]').first().textContent())!,
        );
        expect(structured).toMatchObject({ '@type': 'Course', name: subject });
        const shareUrl = await published
          .locator('meta[property="og:image"]')
          .first()
          .getAttribute('content');
        const image = await visitor.request.get(shareUrl!);
        expect(image.headers()['content-type']).toContain('image/png');
        expect((await image.body()).subarray(1, 4).toString()).toBe('PNG');
        expect(await (await visitor.request.get('/sitemap.xml')).text()).toContain(
          '/' + locale + '/p/' + slug,
        );
        expect(await (await visitor.request.get('/robots.txt')).text()).toContain('/sitemap.xml');
        const invite = await owner.post('/api/admin/accounts/invitations', {
          data: { email, locale, courseId },
        });
        expect(invite.ok(), await invite.text()).toBe(true);
        const registered = await learner.request.post('/api/accounts/register', {
          data: {
            email,
            password: learnerPassword,
            name: 'Studio student',
            locale,
            code: (await invite.json()).code,
          },
        });
        expect(registered.ok(), await registered.text()).toBe(true);
        await signIn(learner.request, email, learnerPassword, locale);
        await patch(owner, 'smtp', {
          host: process.env.TC_SMTP_HOST,
          port: (smtp.server.address() as AddressInfo).port,
          tls: 'implicit',
          from: 'studio@example.test',
        });
        await page.goto('/' + locale + '/admin/broadcasts');
        await hydrated(page);
        await page.getByRole('combobox', { name: b.audience }).click();
        await page.getByRole('option', { name: subject, exact: true }).click();
        await page.getByLabel(b.subject, { exact: true }).fill(subject);
        await page.getByLabel(b.body, { exact: true }).fill(body);
        await page.getByRole('button', { name: b.test, exact: true }).click();
        await expect.poll(() => received.filter((v) => v === ownerEmail).length).toBe(1);
        await page.getByRole('button', { name: b.send, exact: true }).click();
        await expect
          .poll(() => received.filter((v) => v === email).length, { timeout: 30000 })
          .toBe(1);
        await page.reload();
        await expect(page.getByRole('heading', { name: subject })).toBeVisible();
        await screenshot(page, 'broadcast-' + locale);

        await patch(owner, 'smtp', null);
        const student = await learner.newPage();
        await student.goto('/' + locale + '/profile');
        await hydrated(student);
        const cdp = await learner.newCDPSession(student);
        await cdp.send('WebAuthn.enable');
        await cdp.send('WebAuthn.addVirtualAuthenticator', {
          options: {
            protocol: 'ctap2',
            transport: 'internal',
            hasResidentKey: true,
            hasUserVerification: true,
            isUserVerified: true,
            automaticPresenceSimulation: true,
          },
        });
        await student.getByRole('button', { name: s.addKey }).click();
        await expect(student.getByText(s.added, { exact: true })).toBeVisible({ timeout: 20000 });
        await learner.clearCookies();
        await student.goto('/' + locale + '/sign-in?next=/' + locale + '/profile');
        await hydrated(student);
        await student.getByRole('button', { name: s.passkey }).click();
        await expect(student).toHaveURL(new RegExp('/' + locale + '/profile$'), { timeout: 20000 });
        await hydrated(student);
        const current = student
          .getByRole('region', { name: s.title, exact: true })
          .getByLabel(s.password, { exact: true });
        await current.fill(learnerPassword);
        const enrolling = student.waitForResponse(
          (r) => new URL(r.url()).pathname === '/api/auth/two-factor/enable',
        );
        await student.getByRole('button', { name: s.enable, exact: true }).click();
        const enrollment = await enrolling;
        if (!enrollment.ok())
          throw Error(
            'Two-step enrollment failed: ' + JSON.stringify((await enrollment.json()).error),
          );
        const key = student.getByLabel(s.secret, { exact: true });
        await expect(key).toBeVisible();
        const secret = await key.inputValue();
        await student.getByLabel(s.code, { exact: true }).fill(totp(secret));
        await student.getByRole('button', { name: s.verify, exact: true }).click();
        await expect(student.getByText(s.enabled, { exact: true })).toBeVisible();
        await learner.clearCookies();
        await student.goto('/' + locale + '/sign-in?next=/' + locale + '/profile');
        await hydrated(student);
        await student.getByLabel(a.signIn.email, { exact: true }).fill(email);
        await student.getByLabel(a.signIn.password, { exact: true }).fill(learnerPassword);
        // The browser suite deliberately shares one client address. Only a rate-limit
        // response is retryable; authentication errors must surface immediately.
        let signInStatus = 0;
        await expect
          .poll(
            async () => {
              const pending = student.waitForResponse(
                (r) =>
                  new URL(r.url()).pathname === '/api/accounts/sign-in' &&
                  r.request().method() === 'POST',
              );
              await student.getByRole('button', { name: a.signIn.submit, exact: true }).click();
              signInStatus = (await pending).status();
              return signInStatus;
            },
            { timeout: 45000 },
          )
          .not.toBe(429);
        expect(signInStatus).toBe(200);
        await expect(student.getByLabel(s.code, { exact: true })).toBeVisible();
        await screenshot(student, 'sign-in-challenge-' + locale);
        // The enrollment just used this window's code, and a slow host can cross into the next
        // window between typing and checking: if a code is refused, try the current one again.
        const enabled = student.getByText(s.enabled, { exact: true });
        await expect(async () => {
          if (await enabled.isVisible()) return;
          await student.getByLabel(s.code, { exact: true }).fill(totp(secret));
          await student.getByRole('button', { name: s.verify }).click();
          await expect(enabled).toBeVisible({ timeout: 5000 });
        }).toPass({ intervals: [10_000], timeout: 75_000 });
      } finally {
        await patch(owner, 'smtp', null);
        await patch(owner, 'region', config.region);
        await learner.close();
        await visitor.close();
        await new Promise<void>((resolve) => smtp.close(resolve));
      }
    },
  );
}

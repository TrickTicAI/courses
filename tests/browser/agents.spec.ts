import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { mkdir } from 'node:fs/promises';
import en from '../../modules/access-tokens/messages/en.json' with { type: 'json' };
import he from '../../modules/access-tokens/messages/he.json' with { type: 'json' };
import aiEn from '../../modules/ai-writing/messages/en.json' with { type: 'json' };
import aiHe from '../../modules/ai-writing/messages/he.json' with { type: 'json' };
import coursesEn from '../../modules/courses/messages/en.json' with { type: 'json' };
import coursesHe from '../../modules/courses/messages/he.json' with { type: 'json' };

async function screenshot(page: Page, name: string) {
  const dir = process.env.AGENT_SCREENSHOTS;
  if (dir) {
    await mkdir(dir, { recursive: true });
    // Capture stable form state without a transient success toast over its controls.
    await page.mouse.move(0, 0);
    await expect(page.locator('[role="region"] [role="dialog"]')).toHaveCount(0, {
      timeout: 20000,
    });
    await page.screenshot({ path: dir + '/' + name + '.png' });
    if (name.endsWith('-he')) {
      const size = page.viewportSize()!;
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBeLessThanOrEqual(0);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: dir + '/' + name + '-phone.png' });
      if (name === 'writing-he' || name === 'provider-he') {
        const target =
          name === 'writing-he'
            ? page.getByRole('button', { name: aiHe.save })
            : page.getByRole('button', { name: he.verify });
        await target.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await page.screenshot({ path: dir + '/' + name + '-phone-review.png' });
      }
      await page.setViewportSize(size);
    }
  }
}
async function accessible(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(result.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) }))).toEqual(
    [],
  );
}
for (const locale of ['en', 'he'] as const)
  test(
    'owner creates an agent token, reviews an AI draft and publishes in ' + locale,
    async ({ page }) => {
      test.setTimeout(180000);
      page.setDefaultTimeout(30000);
      page.setDefaultNavigationTimeout(90000);
      const t = locale === 'en' ? en : he,
        a = locale === 'en' ? aiEn : aiHe,
        c = (locale === 'en' ? coursesEn : coursesHe).admin;
      const name = locale === 'en' ? 'Observational drawing' : 'רישום מהתבוננות';
      const section = locale === 'en' ? 'Light and shade' : 'אור וצל',
        edited = locale === 'en' ? 'Drawing shadows' : 'רישום צללים';
      const remote = process.env.STRIPE_FIXTURE_HOST === '0.0.0.0';
      const fixture = createServer(async (req, res) => {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const prompt = JSON.parse(Buffer.concat(chunks).toString());
        if (req.url !== '/v1/chat/completions' || prompt.model !== 'school-fixture') {
          res.writeHead(400);
          res.end();
          return;
        }
        res.setHeader('content-type', 'application/json');
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    title: name,
                    entries: [
                      { heading: section, body: locale === 'en' ? 'Cast shadows' : 'צל מוטל' },
                    ],
                  }),
                },
              },
            ],
            usage: { total_tokens: 16 },
          }),
        );
      });
      fixture.listen(0, remote ? '0.0.0.0' : '127.0.0.1');
      await once(fixture, 'listening');
      const address =
        'http://' +
        (remote ? 'stripe-fixture' : '127.0.0.1') +
        ':' +
        (fixture.address() as AddressInfo).port +
        '/v1';
      try {
        const owner = {
          name: 'School owner',
          email: process.env.E2E_OWNER_EMAIL!,
          password: process.env.E2E_OWNER_PASSWORD!,
        };
        const state = (await (await page.request.get('/api/setup/status')).json()).state;
        if (state === 'unclaimed')
          expect(
            (
              await page.request.post('/api/setup/claim', {
                data: { ...owner, code: process.env.SETUP_CODE },
              })
            ).status(),
          ).toBe(201);
        await expect(async () =>
          expect(
            (
              await page.request.post('/api/accounts/sign-in', {
                data: { email: owner.email, password: owner.password, locale },
              })
            ).status(),
          ).toBe(200),
        ).toPass({ timeout: 90000 });
        if (state !== 'completed')
          expect((await page.request.post('/api/setup/complete', { data: {} })).ok()).toBeTruthy();
        await page.goto('/' + locale + '/admin/developer');
        await expect(page.locator('html[data-hydrated]')).toBeAttached();
        expect(await page.locator('html').getAttribute('dir')).toBe(
          locale === 'he' ? 'rtl' : 'ltr',
        );
        // The page bar's button and the empty token list's both create a token.
        await page.getByRole('button', { name: t.create }).first().click();
        const dialog = page.getByRole('dialog');
        await dialog
          .getByLabel(t.name, { exact: true })
          .fill(locale === 'en' ? 'Studio assistant' : 'עוזר הסטודיו');
        await dialog.getByRole('checkbox', { name: t.scope.content }).check();
        await dialog.getByRole('button', { name: t.issue }).click();
        await expect(dialog.getByLabel(t.secret, { exact: true })).toHaveValue(/^tc_/);
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
        await accessible(page);
        await screenshot(page, 'tokens-' + locale);
        await page.getByRole('tab', { name: t.hooks }).click();
        await page.getByRole('button', { name: t.addHook }).click();
        // Each language's run adds its own receiver; both runs share one school.
        const hook = 'https://events.example.test/school-' + locale;
        await dialog.getByLabel(t.address, { exact: true }).fill(hook);
        await dialog.getByRole('checkbox', { name: t.event.refunded }).check();
        await dialog.getByRole('button', { name: t.addHook }).click();
        await expect(dialog.getByLabel(t.secret, { exact: true })).not.toHaveValue('');
        await page.keyboard.press('Escape');
        // A receiver's actions sit behind ⋯ at its row's end.
        await page
          .getByRole('button', { name: t.actionsFor.replace('{name}', hook) })
          .click();
        await page.getByRole('menuitem', { name: t.disable, exact: true }).click();
        await expect(page.getByText(t.disabled, { exact: true }).last()).toBeVisible();
        await accessible(page);
        await screenshot(page, 'webhooks-' + locale);
        await page.getByRole('tab', { name: t.ai }).click();
        await page.getByRole('radio', { name: t.compatible }).click();
        await page.getByLabel(t.base, { exact: true }).fill(address);
        await page.getByLabel(t.model, { exact: true }).fill('school-fixture');
        await page.getByLabel(t.key, { exact: true }).fill('local-test-double');
        await page.getByRole('button', { name: t.save }).click();
        const verify = page.getByRole('button', { name: t.verify });
        await verify.click();
        await expect(page.getByText(t.verified)).toBeVisible();
        await accessible(page);
        await screenshot(page, 'provider-' + locale);
        await page.goto('/' + locale + '/admin/courses');
        await page.getByRole('button', { name: c.courses.new }).first().click();
        await page.getByLabel(c.create.name, { exact: true }).fill(name);
        await page.getByLabel(c.create.slug, { exact: true }).fill('drawing-' + randomUUID());
        await page.getByRole('radio', { name: c.languages[locale], exact: true }).click();
        await page.getByRole('button', { name: c.create.submit }).click();
        await page.waitForURL(/\/admin\/courses\/[0-9a-f-]{36}$/);
        const id = page.url().split('/').pop();
        await page.getByRole('tab', { name: a.tab }).click();
        await page.getByLabel(a.notes, { exact: true }).fill(name);
        await page.getByRole('button', { name: a.generate }).click();
        await expect(page.getByLabel(a.section + ' 1', { exact: true })).toHaveValue(section);
        await page.getByLabel(a.section + ' 1', { exact: true }).fill(edited);
        await accessible(page);
        await screenshot(page, 'writing-' + locale);
        const before = await (await page.request.get('/api/admin/courses/' + id)).json();
        expect(before.status).toBe('draft');
        await page.getByRole('button', { name: a.save }).click();
        await expect(page.getByRole('tab', { name: c.editor.curriculum })).toHaveAttribute(
          'aria-selected',
          'true',
        );
        const after = await (await page.request.get('/api/admin/courses/' + id)).json();
        expect(after.sections[0].titles[locale]).toBe(edited);
        expect(after.status).toBe('draft');
        expect(
          (
            await page.request.put('/api/admin/ai-writing/provider', {
              headers: { 'content-type': 'application/json' },
              data: 'null',
            })
          ).ok(),
        ).toBe(true);
        await page.getByRole('tab', { name: a.tab }).click();
        await expect(page.getByText(a.missing)).toBeVisible();
        await expect(page.getByRole('button', { name: a.generate })).toBeDisabled();
        await page.getByRole('button', { name: c.editor.publish, exact: true }).click();
        await page.getByRole('dialog').getByRole('button', { name: c.editor.publishAll }).click();
        await expect(page.getByText(c.editor.published, { exact: true })).toBeVisible();
        await page.goto('/' + locale + '/api-reference');
        await expect(page.getByRole('heading', { name: t.ref.title })).toBeVisible();
        await accessible(page);
      } finally {
        await page.request
          .put('/api/admin/ai-writing/provider', {
            data: null,
            headers: { 'content-type': 'application/json' },
          })
          .catch(() => {});
        await new Promise<void>((resolve) => fixture.close(() => resolve()));
      }
    },
  );

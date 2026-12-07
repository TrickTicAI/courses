import { post } from './course-fixture';
import { expect, test } from '@playwright/test';
import en from '../../modules/system/messages/en.json' with { type: 'json' };
import he from '../../modules/system/messages/he.json' with { type: 'json' };

test('owner inspects system health in English and Hebrew and downloads anonymous diagnostics', async ({
  page,
  request,
}) => {
  const email = process.env.E2E_OWNER_EMAIL,
    password = process.env.E2E_OWNER_PASSWORD;
  test.skip(!email || !password, 'Requires the installed owner fixture.');
  expect((await request.get('/api/admin/system/support')).status()).toBe(401);
  const session = await post(page.request, '/api/accounts/sign-in', { email, password, locale: 'en' });
  expect(session.ok(), await session.text()).toBe(true);
  for (const [locale, m] of [
    ['en', en],
    ['he', he],
  ] as const) {
    await page.goto('/' + locale + '/admin/system');
    await expect(page.getByRole('heading', { level: 1, name: m.title })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'en' ? 'ltr' : 'rtl');
    await page.screenshot({
      path: test.info().outputPath('system-' + locale + '.png'),
      fullPage: true,
    });
  }
  // The daily update check is a switch: off, then on again, and it stays as set after a reload.
  const checks = page.getByRole('switch', { name: he.autoChecks });
  await expect(checks).toBeChecked();
  await checks.click();
  await expect(checks).not.toBeChecked();
  await page.reload();
  await expect(checks).not.toBeChecked();
  await checks.click();
  await expect(checks).toBeChecked();
  const file = await page.request.get('/api/admin/system/support');
  expect(file.headers()['content-disposition']).toContain('attachment');
  expect(await file.json()).toHaveProperty('statuses.database', 'ok');
  expect(await file.text()).not.toContain(email!);
});

import { expect, test, type Page } from '@playwright/test';
import { deriveBrand } from '../../src/lib/brand';
import { LOCALES, settle, url } from './pages';

// Keyboard semantics run once per locale. Focus visibility and brand colours use both themes.
const behavior = { tag: '@theme-independent' };

const focusedInside = (page: Page, selector: string) => page.evaluate((sel) => !!document.activeElement?.closest(sel), selector);

for (const locale of LOCALES) {
  const rtl = locale === 'he';

  test(`${locale} dialog traps focus, closes on Escape and returns focus`, behavior, async ({ page }) => {
    await page.goto(url(locale, 'components/overlays'));
    await settle(page);
    const trigger = page.getByRole('button', { name: rtl ? 'הזמנת תלמיד' : 'Invite a student' });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleName(rtl ? 'הזמנת תלמיד' : 'Invite a student');
    await expect.poll(() => focusedInside(page, '[role=dialog]')).toBe(true);
    // Base UI's focus guards hold focus for a moment at the dialog's edges and hand it back inside.
    const settledInside = () =>
      expect
        .poll(() => page.evaluate(() => (document.activeElement?.hasAttribute('data-base-ui-focus-guard') ? 'guard' : !!document.activeElement?.closest('[role=dialog]'))))
        .toBe(true);
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      await settledInside();
    }
    await page.keyboard.press('Shift+Tab');
    await settledInside();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test(`${locale} menu moves with arrow keys, opens its submenu toward the reading direction`, behavior, async ({ page }) => {
    await page.goto(url(locale, 'components/overlays'));
    await settle(page);
    const trigger = page.getByRole('button', { name: rtl ? 'פעולות' : 'Actions', exact: true });
    await trigger.focus();
    await page.keyboard.press('ArrowDown');
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(page.getByRole('menuitem', { name: rtl ? 'עריכה' : 'Edit' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: rtl ? 'שכפול' : 'Duplicate' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    const sub = page.getByRole('menuitem', { name: rtl ? 'העברה אל' : 'Move to' });
    await expect(sub).toBeFocused();
    // The submenu opens with the arrow that points the way text reads.
    await page.keyboard.press(rtl ? 'ArrowLeft' : 'ArrowRight');
    await expect(page.getByRole('menuitem', { name: rtl ? 'פרק 1' : 'Part 1' })).toBeFocused();
    const [subBox, parentBox] = await Promise.all([page.getByRole('menu').last().boundingBox(), menu.first().boundingBox()]);
    if (rtl) expect(subBox!.x).toBeLessThan(parentBox!.x);
    else expect(subBox!.x).toBeGreaterThan(parentBox!.x);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test(`${locale} tabs switch with arrow keys`, behavior, async ({ page }) => {
    await page.goto(url(locale, 'components/navigation'));
    await settle(page);
    const first = page.getByRole('tab', { name: rtl ? 'שיעורים' : 'Lessons' });
    await first.focus();
    await page.keyboard.press(rtl ? 'ArrowLeft' : 'ArrowRight');
    const second = page.getByRole('tab', { name: rtl ? 'תלמידים' : 'Students' });
    await expect(second).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(second).toHaveAttribute('aria-selected', 'true');
  });

  test(`${locale} focus is visible on buttons, links and fields`, async ({ page }) => {
    await page.goto(url(locale, 'components/actions'));
    await settle(page);
    await page.keyboard.press('Tab'); // skip link or first control
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      const visible = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return true;
        const s = getComputedStyle(el);
        const ring = s.boxShadow !== 'none' && s.boxShadow !== '';
        const outline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0;
        return ring || outline;
      });
      expect(visible, `focus ring on tab stop ${i}`).toBe(true);
    }
  });

  test(`${locale} controls are labelled and errors are announced`, behavior, async ({ page }) => {
    await page.goto(url(locale, 'components/forms'));
    await settle(page);
    const email = page.getByRole('textbox', { name: rtl ? 'מייל' : 'E-mail' });
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(email).toHaveAccessibleDescription(rtl ? 'צריך כתובת מייל מלאה' : 'Enter a full e-mail address');
    await expect(page.getByRole('checkbox', { name: rtl ? 'שיעורים חדשים' : 'New lessons' })).toBeChecked();
    await expect(page.getByRole('switch', { name: rtl ? 'להציג ביקורות' : 'Show reviews' })).toBeChecked();
    const level = page.getByRole('combobox', { name: rtl ? 'רמה' : 'Level' });
    await level.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('listbox')).toBeVisible();
    await expect(page.getByRole('option', { name: rtl ? 'מתחילים' : 'Beginner' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('option', { name: rtl ? 'מתקדמים' : 'Intermediate' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('listbox')).toBeHidden();
    await expect(level).toContainText(rtl ? 'מתקדמים' : 'Intermediate');
  });

  test(`${locale} directional icons mirror in right to left`, behavior, async ({ page }) => {
    await page.goto(url(locale, 'components/navigation'));
    await settle(page);
    const transform = await page.locator('nav[aria-label] .icon-dir').first().evaluate((el) => getComputedStyle(el).transform);
    if (rtl) expect(transform).toBe('matrix(-1, 0, 0, 1, 0, 0)');
    else expect(transform).toBe('none');
  });

  test(`${locale} the phone table stacks instead of scrolling`, behavior, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(url(locale, 'screens/admin-courses'));
    await settle(page);
    const row = page.locator('[data-slot=data-table] tbody tr').first();
    await expect(row).toHaveCSS('display', 'grid');
    const table = page.locator('[data-slot=data-table]').first();
    const overflow = await table.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test(`${locale} a toast lets clicks through to what it covers and closes from its button`, behavior, async ({ page }) => {
    await page.goto(url(locale, 'components/overlays'));
    await settle(page);
    await page.getByRole('button', { name: rtl ? 'להציג הודעה' : 'Show a toast' }).click();
    const note = page.locator('[role=dialog][data-type=success]');
    await expect(note).toBeVisible();
    // F6 is the keyboard way to the notifications; focus there also holds the toast's timeout.
    await page.keyboard.press('F6');
    await expect.poll(() => focusedInside(page, '[data-base-ui-portal]')).toBe(true);
    // Wait for the slide-in to finish so the box is where it stays.
    await expect.poll(() => note.evaluate((el) => el.getAnimations().length)).toBe(0);
    // The card's text area does not take the pointer: a click there reaches the page beneath it,
    // so an action the note happens to cover (Add lesson in the course editor) still works.
    const title = await note.getByText(rtl ? 'הקורס נשמר' : 'Course saved').boundingBox();
    const point = { x: title!.x + title!.width / 2, y: title!.y + title!.height / 2 };
    const hit = await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('[role=dialog][data-type]'), point);
    expect(hit).toBe(false);
    // Its named close button still takes the pointer and dismisses it.
    const close = note.getByRole('button');
    await expect(close).toHaveCount(1);
    await expect(close).toHaveAccessibleName(/.+/);
    await close.click();
    await expect(note).toHaveCount(0);
  });
}

test('reduced motion turns transitions off', behavior, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url('en', 'components/actions'));
  await settle(page);
  const duration = await page.locator('[data-slot=button]').first().evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration));
  expect(duration).toBeLessThan(0.001);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const normal = await page.locator('[data-slot=button]').first().evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration));
  expect(normal).toBeGreaterThan(0.05);
});

test('a brand colour from the settings restyles the page at run time', async ({ page }, info) => {
  const mode = info.project.name.endsWith('dark') ? 'dark' : 'light';
  const hex = deriveBrand('#be185d', mode).brand;
  const rgb = `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
  await page.goto(url('en', 'screens/home') + '?brand=be185d');
  await settle(page);
  await expect(page.locator('[data-slot=link-button]').filter({ hasText: 'Browse courses' }).first()).toHaveCSS('background-color', rgb);
});

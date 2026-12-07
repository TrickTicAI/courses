/**
 * The main journeys with the keyboard alone: no clicks. Every element reached shows a visible
 * focus indicator. (The journey's final quiz is also answered with the keyboard.)
 */
import { test, expect, type Page } from '@playwright/test';
import uiEn from '../../platform/ui/src/messages/en.json' with { type: 'json' };
import uiHe from '../../platform/ui/src/messages/he.json' with { type: 'json' };
import { expectNoProblems, fresh, hydrated, locale, texts as t, watch } from './lib/journey';
import { people } from './lib/screens';

let world: Awaited<ReturnType<typeof people>>;
test.describe.configure({ mode: 'serial', timeout: 90_000 });
test.beforeAll(async ({ browser }) => {
  world = await people(browser);
});
test.afterAll(async () => {
  for (const context of Object.values(world?.contexts ?? {})) await context.close();
});
test.afterEach(expectNoProblems);

/** Press Tab until the focused element matches, checking each stop has a visible focus ring. */
async function tabTo(page: Page, matches: (el: { tag: string; text: string; label: string; role: string; type: string }) => boolean, back = false) {
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
    const el = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null;
      if (!a || a === document.body) return null;
      // The ring may sit on the element or on the card around it (has-[a:focus-visible]:ring).
      const shows = (el: Element) => {
        const style = getComputedStyle(el);
        return (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0) || (style.boxShadow !== 'none' && style.boxShadow !== '');
      };
      let ring = !a.matches(':focus-visible');
      for (let el: Element | null = a, i = 0; el && i < 6 && !ring; el = el.parentElement, i++) ring = shows(el);
      return {
        tag: a.tagName.toLowerCase(),
        text: (a.innerText || '').trim(),
        label: a.getAttribute('aria-label') ?? '',
        role: a.getAttribute('role') ?? '',
        type: a.getAttribute('type') ?? '',
        ring,
        describe: a.outerHTML.slice(0, 160),
      };
    });
    if (!el) continue;
    expect(el.ring, 'no visible focus on ' + el.describe).toBe(true);
    if (matches(el)) return;
  }
  throw new Error('Tab never reached the element on ' + page.url());
}
const named = (name: string) => (el: { text: string; label: string }) => el.text.includes(name) || el.label.includes(name);

test('a visitor skips to the content, opens a course and signs in with the keyboard', async ({ browser }) => {
  const page = await fresh(browser);
  const { state } = world;
  await page.goto('/' + state.locale);
  // The first stop is the skip link, and it moves focus past the header.
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus')).toHaveText((locale === 'he' ? uiHe : uiEn).nav.skip);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
  await tabTo(page, named(state.course.title));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: state.course.title })).toBeVisible();
  // The purchase box appears once the browser knows who is visiting; tabbing before that only cycles the page.
  await expect(page.getByRole('link', { name: t.billing.slot.signInToBuy })).toBeVisible();
  await tabTo(page, (el) => el.tag === 'a' && named(t.billing.slot.signInToBuy)(el));
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/sign-in/);
  await hydrated(page);
  // Sign-in can be refused for a moment by the per-address limit: then type it all again.
  await expect(async () => {
    await page.locator('body').focus();
    await tabTo(page, (el) => el.tag === 'input' && el.type === 'email');
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type(state.learner.email);
    await tabTo(page, (el) => el.tag === 'input' && el.type === 'password');
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type(state.learner.password);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp('/courses/' + state.course.slug + '$'), { timeout: 5000 });
  }).toPass({ timeout: 60_000 });
});

test('a learner opens a lesson, moves on and finds the certificate with the keyboard', async () => {
  const { state, contexts } = world;
  const page = await contexts.learner.newPage();
  watch(page);
  await page.goto('/' + state.locale + '/courses/' + state.course.slug);
  // Access was given back to the learner after the refund (lib/screens.ts). The access box appears once
  // the browser knows who is signed in; tabbing before that only cycles the page.
  const ways = [t.courses.mine.review, t.courses.mine.resume, t.courses.mine.start];
  await expect(page.getByRole('complementary').getByRole('link').filter({ hasText: new RegExp(ways.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')) }).first()).toBeVisible();
  await tabTo(page, (el) => el.tag === 'a' && ways.some((w) => named(w)(el)));
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/learn\//);
  await tabTo(page, (el) => el.tag === 'a' && el.text === t.courses.lesson.next);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: state.lessons[1] })).toBeVisible();
  await page.goto('/' + state.locale + '/certificates');
  // The account menu opens with Enter and closes with Escape.
  await tabTo(page, (el) => named(t.core.frame.account)(el));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  await tabTo(page, (el) => el.tag === 'a' && named(t.courses.certificates.verify)(el));
  await page.keyboard.press('Enter');
  await expect(page.getByText(t.courses.verifyPage.valid)).toBeVisible();
  await page.close();
});

test('the owner moves through the admin area and its dialogs with the keyboard', async () => {
  const { state, contexts } = world;
  const page = await contexts.owner.newPage();
  watch(page);
  await page.goto('/' + state.locale + '/admin/orders');
  await tabTo(page, (el) => el.tag === 'a' && el.text === t.courses.admin.courses.title);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/admin\/courses$/);
  // A dialog takes focus, Escape closes it and focus returns to the button that opened it.
  await tabTo(page, (el) => el.tag === 'button' && named(t.courses.admin.courses.new)(el));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  // Focus moves into the dialog a frame after it appears: wait for it rather than sample once.
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('dialog, [role=dialog]'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.locator(':focus')).toContainText(t.courses.admin.courses.new);
  // The course editor's tabs follow the arrow keys.
  await tabTo(page, (el) => el.tag === 'a' && named(state.course.title)(el));
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/admin\/courses\/[0-9a-f-]{36}$/);
  await tabTo(page, (el) => el.role === 'tab');
  const first = await page.locator(':focus').innerText();
  await page.keyboard.press(state.locale === 'he' ? 'ArrowLeft' : 'ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.locator(':focus')).not.toHaveText(first);
  await expect(page.locator('[role=tab]:focus')).toHaveAttribute('aria-selected', 'true');
  await page.close();
});

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { expect, type Browser, type Page, test } from '@playwright/test';
import accountsEn from '../../../modules/accounts/messages/en.json' with { type: 'json' };
import accountsHe from '../../../modules/accounts/messages/he.json' with { type: 'json' };
import setupEn from '../../../modules/setup/messages/en.json' with { type: 'json' };
import setupHe from '../../../modules/setup/messages/he.json' with { type: 'json' };
import settingsEn from '../../../modules/settings/messages/en.json' with { type: 'json' };
import settingsHe from '../../../modules/settings/messages/he.json' with { type: 'json' };
import coursesEn from '../../../modules/courses/messages/en.json' with { type: 'json' };
import coursesHe from '../../../modules/courses/messages/he.json' with { type: 'json' };
import billingEn from '../../../modules/billing/messages/en.json' with { type: 'json' };
import billingHe from '../../../modules/billing/messages/he.json' with { type: 'json' };
import couponsEn from '../../../modules/coupons/messages/en.json' with { type: 'json' };
import couponsHe from '../../../modules/coupons/messages/he.json' with { type: 'json' };
import ordersEn from '../../../modules/orders/messages/en.json' with { type: 'json' };
import ordersHe from '../../../modules/orders/messages/he.json' with { type: 'json' };
import coreEn from '../../../platform/i18n/messages/en.json' with { type: 'json' };
import coreHe from '../../../platform/i18n/messages/he.json' with { type: 'json' };

import arabic from '../../../platform/i18n/languages/ar.json' with { type: 'json' };

export type Locale = 'en' | 'he' | 'ar';
export const locale = (process.env.E2E_LOCALE ?? 'en') as Locale;
export const rtl = locale === 'he' || locale === 'ar';
export const texts = {
  ar: arabic.messages,
  en: {
    accounts: accountsEn,
    setup: setupEn,
    settings: settingsEn,
    courses: coursesEn,
    billing: billingEn,
    coupons: couponsEn,
    orders: ordersEn,
    core: coreEn,
  },
  he: {
    accounts: accountsHe,
    setup: setupHe,
    settings: settingsHe,
    courses: coursesHe,
    billing: billingHe,
    coupons: couponsHe,
    orders: ordersHe,
    core: coreHe,
  },
}[locale];

/** Fill ICU-style {placeholders} the way the interface shows them. */
export const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));

/** What the journey leaves behind for the keyboard, accessibility and load-time suites. */
export interface JourneyState {
  locale: Locale;
  owner: { email: string; password: string };
  learner: { email: string; password: string };
  course: { id: string; slug: string; title: string };
  lessons: string[];
  quizUrl: string;
  orderId: string;
  certificateUrl: string;
}
const output = process.env.E2E_OUTPUT ?? 'test-results/e2e';
const statePath = output + '/state.json';
export function saveState(state: JourneyState) {
  mkdirSync(output, { recursive: true });
  writeFileSync(statePath, JSON.stringify(state, null, 2));
}
export const sessionFile = (who: 'owner' | 'learner') => output + '/session-' + who + '.json';
export function journeyState(): JourneyState {
  return JSON.parse(readFileSync(statePath, 'utf8'));
}

/** Any server error or uncaught page error fails the test, even when the page recovers. */
export const problems: string[] = [];
export async function fresh(browser: Browser, options: Parameters<Browser['newContext']>[0] = {}) {
  const context = await browser.newContext({ locale, ...options });
  const page = await context.newPage();
  watch(page);
  return page;
}
/** Wait until the page is interactive: typing into a form before that is lost on submit. */
export const hydrated = (page: Page) => expect(page.locator('html[data-hydrated]')).toBeAttached({ timeout: 30_000 });

export function watch(page: Page) {
  // Every full page load waits for the app to become interactive, as a person waits to see it.
  const goto = page.goto.bind(page);
  page.goto = async (...args: Parameters<Page['goto']>) => {
    const response = await goto(...args);
    await hydrated(page);
    return response;
  };
  page.on('pageerror', (error) => problems.push('page error on ' + page.url() + ': ' + error.message));
  page.on('response', (response) => {
    if (response.status() >= 500) problems.push(response.status() + ' ' + response.url());
  });
}

export const shot = (page: Page, name: string) =>
  page.screenshot({ path: test.info().outputPath(name + '-' + locale + '.png'), fullPage: true });

/** Sign in through the sign-in page, waiting out the per-address sign-in limit. */
export async function signIn(page: Page, email: string, password: string, next = '') {
  const t = texts.accounts.signIn;
  await expect(async () => {
    await page.goto('/' + locale + '/sign-in' + (next ? '?next=' + encodeURIComponent(next) : ''));
    await page.getByLabel(t.email).fill(email);
    await page.getByLabel(t.password, { exact: true }).fill(password);
    await page.getByRole('button', { name: t.submit }).click();
    await expect(page).not.toHaveURL(/\/sign-in/, { timeout: 4000 });
  }).toPass({ timeout: 60_000 });
}

export async function expectNoProblems() {
  expect(problems.splice(0)).toEqual([]);
}

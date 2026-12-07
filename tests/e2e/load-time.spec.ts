/**
 * Load time of the main public and signed-in pages on the production image, against the
 * budgets in budgets.json. Each page is measured for:
 *  - server response (time to first byte, median of several warm requests),
 *  - largest contentful paint on a mobile profile (slow 4G and a 4x slower CPU, median of 3),
 *  - interaction delay of a typical action on that page under the same profile,
 *  - first-load script: compressed bytes of JavaScript the page loads,
 *  - rounds of data fetching the browser does after the page arrives (0 or 1),
 *  - for pages led by an uploaded picture: the pictures it fetches (one request each, resized).
 * Measurements are written to $E2E_OUTPUT/load-time-<locale>.json; docs/performance records them.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import budgets from './budgets.json' with { type: 'json' };
import { locale, texts as t } from './lib/journey';
import { people, type Audience } from './lib/screens';

interface Measured {
  route: string;
  audience: Audience;
  responseMs: number;
  lcpMs: number;
  interactionMs: number | null;
  scriptKb: number;
  dataRounds: number;
  pictures?: Picture[];
}
/** An uploaded picture the page fetched: its address, status and size on the wire. */
interface Picture {
  url: string;
  status: number;
  kb: number;
}
interface Target {
  route: string;
  audience: Audience;
  /** A typical action on the page, for interaction delay. */
  interact?: (page: Page) => Promise<void>;
}
const targets: Target[] = [
  ...['/admin/pages', '/admin/sign-in', '/admin/broadcasts', '/admin/import-export', '/admin/personal-data'].map(route => ({route,audience:'owner' as const})),
  {route:'/personal-data',audience:'learner'}, {route:'/profile',audience:'learner'},
  {route:'/unsubscribe',audience:'visitor'}, {route:'/languages',audience:'visitor'}, {route:'/p/[slug]',audience:'visitor'},
  { route: '/', audience: 'visitor' },
  {
    route: '/courses',
    audience: 'visitor',
    interact: async (page) => {
      await page.getByRole('searchbox').first().click();
      await page.keyboard.type('po');
    },
  },
  {
    route: '/courses/[slug]',
    audience: 'visitor',
    interact: (page) =>
      page
        .locator('[data-slot=purchase]:visible')
        .getByRole('button', { name: t.billing.slot.haveCoupon })
        .click(),
  },
  {
    route: '/sign-in',
    audience: 'visitor',
    interact: (page) => page.getByLabel(t.accounts.signIn.email).click(),
  },
  { route: '/dashboard', audience: 'learner' },
  { route: '/my-courses', audience: 'learner' },
  {
    route: '/learn/[lessonId]',
    audience: 'learner',
    // The player has no menus; moving focus is its everyday key press.
    interact: (page) => page.keyboard.press('Tab'),
  },
  { route: '/certificates', audience: 'learner' },
  {
    route: '/admin/courses',
    audience: 'owner',
    interact: (page) =>
      page.getByRole('button', { name: t.courses.admin.courses.new }).first().click(),
  },
  { route: '/admin/courses/[id]', audience: 'owner' },
  { route: '/admin/system', audience: 'owner' },
  { route: '/admin/orders', audience: 'owner' },
  { route: '/admin/teaching', audience: 'owner' },
  { route: '/admin/teaching/[id]', audience: 'owner' },
  { route: '/admin/groups', audience: 'owner' },
  { route: '/offers', audience: 'visitor' },
  { route: '/recovery/[token]', audience: 'visitor' },
  { route: '/memberships', audience: 'learner' },
  { route: '/affiliates', audience: 'learner' },
  { route: '/admin/offers', audience: 'owner' },
  { route: '/admin/affiliates', audience: 'owner' },
  { route: '/admin/payments', audience: 'owner' },
  { route: '/admin/developer', audience: 'owner' },
  { route: '/api-reference', audience: 'visitor' },
];

let world: Awaited<ReturnType<typeof people>>;
const resultFile = (process.env.E2E_OUTPUT ?? 'test-results/e2e') + `/load-time-${locale}.json`;
const saved = (): Measured[] => (existsSync(resultFile) ? JSON.parse(readFileSync(resultFile, 'utf8')).results : []);
test.describe.configure({ timeout: 120_000 });
test.beforeAll(async ({ browser }) => {
  world = await people(browser);
});
test.afterAll(async () => {
  for (const context of Object.values(world?.contexts ?? {})) await context.close();
});

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;

/** Time to the response headers, with the person's cookies, after two warm-up requests. */
async function responseTime(context: BrowserContext, url: string) {
  const cookie = (await context.cookies(url)).map((c) => `${c.name}=${c.value}`).join('; ');
  const times: number[] = [];
  for (let i = 0; i < 9; i++) {
    const start = performance.now();
    const response = await fetch(url, { headers: { cookie, accept: 'text/html' }, redirect: 'manual' });
    const elapsed = performance.now() - start;
    expect(response.status, url).toBe(200);
    await response.arrayBuffer();
    if (i >= 2) times.push(elapsed);
  }
  return Math.round(median(times));
}

/**
 * The CPU slowdown that makes this machine behave like the reference phone: the budget's slowdown,
 * scaled by how fast this machine runs a fixed benchmark compared with the reference machine.
 */
let calibrated: number | undefined;
async function slowdown(page: Page) {
  if (calibrated === undefined) {
    const ms = await page.evaluate(() => {
      const runs: number[] = [];
      for (let r = 0; r < 5; r++) {
        const start = performance.now();
        let x = 0;
        for (let i = 0; i < 2e7; i++) x += Math.sqrt(i) * (i & 7);
        runs.push(performance.now() - start + (x < 0 ? 1 : 0));
      }
      return Math.min(...runs);
    });
    const m = budgets.mobile;
    calibrated = Math.min(m.cpuSlowdown * 2, Math.max(1, (m.cpuSlowdown * m.referenceBenchmarkMs) / ms));
    console.log(`CPU benchmark ${ms.toFixed(1)} ms; phone slowdown ${calibrated.toFixed(2)}x`);
  }
  return calibrated;
}

/** A fresh mobile tab (no cache) on slow 4G with a slower CPU, sharing the person's cookies. */
async function mobilePage(context: BrowserContext) {
  const mobile = await context.browser()!.newContext({
    locale,
    viewport: { width: 390, height: 844 },
    // A phone's screen is its viewport. Without this the context keeps the desktop project's
    // 1920-pixel screen, and Chromium's preload scanner picks srcset widths for that screen.
    screen: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    storageState: await context.storageState(),
  });
  const page = await mobile.newPage();
  const pictures: Picture[] = [];
  page.on('response', async (response) => {
    const url = new URL(response.url());
    if (!url.pathname.startsWith('/api/courses/media/')) return;
    const kb = response.status() === 200 ? Math.round((await response.body().catch(() => Buffer.alloc(0))).length / 1024) : 0;
    pictures.push({ url: url.pathname + url.search, status: response.status(), kb });
  });
  const cdp = await mobile.newCDPSession(page);
  const m = budgets.mobile;
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: m.latencyMs,
    downloadThroughput: (m.downloadKbps * 1024) / 8,
    uploadThroughput: (m.uploadKbps * 1024) / 8,
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: await slowdown(page) });
  await page.addInitScript(() => {
    const w = window as unknown as { __lcp: number; __inp: number };
    w.__lcp = 0;
    w.__inp = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) w.__lcp = entry.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    // Interactions only (taps, clicks, key presses), as INP counts them; hovering is not one.
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        if ((entry as PerformanceEventTiming).interactionId) w.__inp = Math.max(w.__inp, entry.duration);
    }).observe({ type: 'event', buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
  });
  return { page, pictures, close: () => mobile.close() };
}

/** Read the paint before interacting. Each pair of readings shares one cold navigation. */
async function mobileSample(context: BrowserContext, url: string, interact: Target['interact']) {
  const { page, pictures, close } = await mobilePage(context);
  try {
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(500); // the observer reports the final candidate after paint
    const lcpMs = await page.evaluate(() => (window as unknown as { __lcp: number }).__lcp);
    if (!interact) return { lcpMs, interactionMs: null, pictures };

    await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
    await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
    await page.evaluate(() => new Promise((done) => requestIdleCallback(() => done(null), { timeout: 5000 })));
    await interact(page);
    await page.waitForTimeout(500);
    const interactionMs = await page.evaluate(() => (window as unknown as { __inp: number }).__inp);
    return { lcpMs, interactionMs, pictures };
  } finally {
    await close();
  }
}

/**
 * Compressed first-load JavaScript (the scripts the page's HTML names, including the chunks its
 * payload asks for to hydrate, as Next.js counts it; code a page loads later on demand is not
 * included) and the rounds of browser data fetching.
 */
async function scriptsAndRounds(context: BrowserContext, url: string) {
  const page = await context.newPage();
  // Rounds are told apart by timing: a request that starts after another one ended waited on it.
  // Independent requests a page sends together can finish within a millisecond on a fast runner,
  // before the next one is sent, and would count as a second round. A fixed round-trip latency
  // (far longer than the gap between requests sent together, far shorter than a real wait on a
  // response) keeps them overlapping, so the count depends on the page, not the runner's speed.
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 200,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  const api: { start: number; end: number }[] = [];
  const started = new Map<object, number>();
  page.on('request', (r) => {
    // LCP measures image and media loads. Count data fetched for this page, including RSC,
    // while the router's speculative prefetches belong to possible future navigations.
    if (['fetch', 'xhr'].includes(r.resourceType()) && !r.headers()['next-router-prefetch']) {
      started.set(r, Date.now());
    }
  });
  page.on('requestfinished', (r) => {
    const start = started.get(r);
    if (start !== undefined) api.push({ start, end: Date.now() });
  });
  const response = await page.goto(url, { waitUntil: 'load' });
  const html = (await response?.text()) ?? '';
  // Script tags plus the chunks the page's server-rendered payload names for hydration.
  const named = [...new Set([...html.matchAll(/static\/chunks\/[^"'\\]+?\.js/g)].map((m) => '/_next/' + m[0]))];
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
  const bytes = await page.evaluate(
    (paths) =>
      performance
        .getEntriesByType('resource')
        .filter((e) => paths.includes(new URL(e.name).pathname))
        .reduce((sum, e) => sum + (e as PerformanceResourceTiming).encodedBodySize, 0),
    named,
  );
  await page.close();
  // A request waits on another when it starts after that one ended: count the longest chain.
  const sorted = api.sort((a, b) => a.start - b.start);
  const round: number[] = [];
  sorted.forEach((r, i) => {
    round[i] = 1 + Math.max(0, ...sorted.slice(0, i).map((q, j) => (q.end <= r.start ? round[j]! : 0)));
  });
  return { scriptKb: Math.round(bytes / 1024), dataRounds: Math.max(0, ...round) };
}

for (const target of targets) {
  test(`${target.route} loads within the budgets (${locale})`, async () => {
    const context = world.contexts[target.audience];
    const url = new URL(world.at(target.route), test.info().project.use.baseURL!).href;
    const samples = [];
    for (let i = 0; i < 3; i++) samples.push(await mobileSample(context, url, target.interact));
    const interactions = samples.map((s) => s.interactionMs).filter((ms) => ms !== null);
    const measured: Measured = {
      route: target.route,
      audience: target.audience,
      responseMs: await responseTime(context, url),
      lcpMs: Math.round(median(samples.map((s) => s.lcpMs))),
      interactionMs: interactions.length ? Math.round(median(interactions)) : null,
      ...(await scriptsAndRounds(context, url)),
    };
    const pictureRoute = budgets.pictureRoutes.includes(target.route);
    if (pictureRoute) measured.pictures = samples[0]!.pictures;
    // Every page's measurement is kept, also when another page misses its budget.
    const results = [...saved().filter((r) => r.route !== measured.route), measured];
    writeFileSync(resultFile, JSON.stringify({ locale, budgets, results }, null, 2));
    console.log(JSON.stringify(measured));
    const responseBudget = target.audience === 'visitor' ? budgets.publicResponseMs : budgets.signedInResponseMs;
    expect.soft(measured.responseMs, 'server response').toBeLessThanOrEqual(responseBudget);
    expect.soft(measured.lcpMs, 'largest contentful paint on mobile').toBeLessThanOrEqual(
      pictureRoute ? budgets.pictureLargestContentfulPaintMs : budgets.largestContentfulPaintMs,
    );
    if (pictureRoute) {
      // The page shows an uploaded picture: one request per shown copy (no redirect to a
      // ticket, no second fetch), resized. A thumbnail and a large view of one picture are two.
      expect(measured.pictures!.length, 'uploaded pictures fetched').toBeGreaterThan(0);
      const urls = measured.pictures!.map((p) => p.url);
      expect.soft(urls, 'each picture fetched once').toEqual([...new Set(urls)]);
      for (const picture of measured.pictures!) {
        expect.soft(picture.status, picture.url).toBe(200);
        expect.soft(picture.url, 'a resized copy').toMatch(/[?&]w=\d+/);
      }
    }
    if (measured.interactionMs !== null)
      expect.soft(measured.interactionMs, 'interaction delay on mobile').toBeLessThanOrEqual(budgets.interactionMs);
    // The 150 KB target is out of reach with the framework alone; each audience keeps a ceiling.
    expect.soft(measured.scriptKb, 'first-load script (compressed KB)').toBeLessThanOrEqual(
      budgets.firstLoadScriptKb.ceiling[target.audience],
    );
    expect.soft(measured.dataRounds, 'rounds of data fetching after the page arrives').toBeLessThanOrEqual(budgets.dataRounds);
  });
}

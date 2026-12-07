import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { site } from './pages';

const budgets = JSON.parse(readFileSync(path.join(import.meta.dirname, '../budgets.json'), 'utf8'));

for (const [page, budget] of Object.entries<{ bytes: number; requests: number }>(budgets.pages)) {
  test(`first-visit budget: /${page}`, async ({ browser }) => {
    const context = await browser.newContext();
    const tab = await context.newPage();
    const sizes: Promise<number>[] = [];
    const urls: string[] = [];
    tab.on('response', (response) => {
      urls.push(response.url());
      // Bytes on the wire (compressed), as a visitor downloads them.
      sizes.push(response.request().sizes().then((s) => s.responseBodySize, () => 0));
    });
    await tab.goto(site() + page, { waitUntil: 'load' });
    await tab.waitForLoadState('networkidle');
    const bytes = (await Promise.all(sizes)).reduce((a, b) => a + b, 0);
    test.info().annotations.push({ type: 'weight', description: `${bytes} bytes in ${urls.length} requests` });
    console.log(`/${page}: ${bytes} bytes in ${urls.length} requests (budget ${budget.bytes} / ${budget.requests})`);
    expect(urls.filter((u) => !u.startsWith(new URL(site()).origin)), 'no third-party requests').toEqual([]);
    expect(bytes).toBeLessThanOrEqual(budget.bytes);
    expect(urls.length).toBeLessThanOrEqual(budget.requests);
    await context.close();
  });
}

test('every built HTML page stays under the per-page HTML budget', () => {
  const dist = path.join(import.meta.dirname, '../dist');
  const walk = (d: string): string[] =>
    readdirSync(d).flatMap((n) => (statSync(path.join(d, n)).isDirectory() ? walk(path.join(d, n)) : [path.join(d, n)]));
  const over = walk(dist)
    .filter((f) => f.endsWith('.html'))
    .map((f) => [path.relative(dist, f), statSync(f).size] as const)
    .filter(([, size]) => size > budgets.htmlBytesPerPage);
  expect(over).toEqual([]);
});

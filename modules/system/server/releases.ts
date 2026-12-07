import { readFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { getSetting, setSetting } from '../../../platform/settings';

export const releaseList =
  'https://api.github.com/repos/TrickTicAI/courses/releases?per_page=100';
const versionPattern =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([a-z0-9]+(?:\.[a-z0-9]+)*))?$/;
export function runningVersion() {
  if (process.env.COURSES_RELEASE && versionPattern.test(process.env.COURSES_RELEASE))
    return process.env.COURSES_RELEASE;
  for (const path of ['installer/VERSION', '../../installer/VERSION']) {
    try {
      return readFileSync(path, 'utf8').trim();
    } catch {
      /* Try the app workspace root. */
    }
  }
  return 'development';
}

// Compare numeric identifiers without losing integer precision.
function numeric(a: string, b: string) {
  return a.length - b.length || a.localeCompare(b, 'en');
}
export function compareVersions(a: string, b: string) {
  const left = versionPattern.exec(a),
    right = versionPattern.exec(b);
  if (!left || !right) return 0;
  for (const i of [1, 2, 3]) {
    const n = numeric(left[i], right[i]);
    if (n) return n;
  }
  if (!left[4] || !right[4]) return Number(!left[4]) - Number(!right[4]);
  const l = left[4].split('.'),
    r = right[4].split('.');
  for (let i = 0; i < Math.min(l.length, r.length); i++) {
    const ln = /^\d+$/.test(l[i]),
      rn = /^\d+$/.test(r[i]);
    const n =
      ln && rn ? numeric(l[i], r[i]) : ln === rn ? l[i].localeCompare(r[i], 'en') : ln ? -1 : 1;
    if (n) return n;
  }
  return l.length - r.length;
}

export async function checkRelease(now = Date.now(), fetcher = fetch) {
  const claimed = await db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(22051701)`);
    const previous = await getSetting('system.release', tx);
    if (!(await getSetting('system.checkUpdates', tx)) || now - previous.attempted < 86_400_000)
      return false;
    await setSetting('system.release', { ...previous, attempted: now }, tx);
    return true;
  });
  if (!claimed) return;
  let latest: string | null = null;
  let unavailable = true;
  try {
    const res = await fetcher(releaseList, {
      redirect: 'error',
      credentials: 'omit',
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const releases = await res.json();
      if (Array.isArray(releases)) {
        const tags = releases.flatMap((item) => {
          const tag =
            typeof item?.tag_name === 'string' && item.tag_name.startsWith('v')
              ? item.tag_name.slice(1)
              : '';
          return !item.draft && versionPattern.test(tag) ? [tag] : [];
        });
        latest = tags.sort(compareVersions).at(-1) ?? null;
        unavailable = false;
      }
    }
  } catch {
    /* Keep a prior notice when the list cannot be reached anonymously. */
  }
  await db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(22051701)`);
    const state = await getSetting('system.release', tx);
    if (state.attempted === now)
      await setSetting(
        'system.release',
        { ...state, latest: unavailable ? state.latest : latest, unavailable },
        tx,
      );
  });
}

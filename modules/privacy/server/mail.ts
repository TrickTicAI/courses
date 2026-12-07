import { sql } from 'drizzle-orm';
import { fromDrizzle } from 'pg-boss';
import { z } from 'zod';
import type { Transaction } from '../../../platform/db';
import { getBoss } from '../../../platform/jobs';
import { unseal } from '../../../platform/settings/crypto';

const purposes = ['accounts.email', 'platform.email'] as const;
const address = z.object({ to: z.email() });
function addressedTo(queue: string, sealed: string, email: string) {
  for (const purpose of queue === 'platform.dead' ? purposes : [queue]) {
    try {
      if (address.parse(unseal(purpose, sealed)).to.toLowerCase() === email.toLowerCase())
        return true;
    } catch (error) {
      if (queue !== 'platform.dead') throw error;
    }
  }
  return false;
}

/** Older jobs contain only a sealed envelope. Inspect it in bounded pages within the erasure transaction. */
export async function eraseAccountMail(tx: Transaction, email: string) {
  const exists = await tx.execute<{ jobs: string | null }>(
    sql`select to_regclass('pgboss.job') as jobs`,
  );
  if (!exists.rows[0]?.jobs) return;
  const boss = await getBoss();
  for (const queue of [...purposes, 'platform.dead']) {
    let last: string | undefined;
    for (;;) {
      const matching = await tx.execute<{ id: string; sealed: string }>(sql`
        select id, data->>'sealed' as sealed from pgboss.job
        where name=${queue} and data ? 'sealed' and (${last ?? null}::uuid is null or id > ${last ?? null}::uuid)
        order by id limit 250 for update`);
      if (!matching.rows.length) break;
      last = matching.rows.at(-1)!.id;
      const ids = matching.rows
        .filter((row) => addressedTo(queue, row.sealed, email))
        .map((row) => row.id);
      if (ids.length) await boss.deleteJob(queue, ids, { db: fromDrizzle(tx, sql) });
    }
  }
}

import { eq, or, sql } from 'drizzle-orm';
import type { z } from 'zod';
import type { Transaction } from '../../../platform/db';
import { ApiProblem } from '../../../platform/http/router';
import { getSetting, setSetting } from '../../../platform/settings';
import { objects, type Backend } from '../db/schema';
import type { s3Settings } from '../settings';
export async function configureStorage(
  tx: Transaction,
  backend: Backend,
  config?: z.infer<typeof s3Settings>,
) {
  await tx.execute(sql`select pg_advisory_xact_lock(140015)`);
  await tx.execute(sql`select pg_advisory_xact_lock(140016)`);
  if (config) {
    const old = await getSetting('storage.s3', tx);
    if (
      old &&
      (old.endpoint !== config.endpoint ||
        old.bucket !== config.bucket ||
        old.region !== config.region)
    ) {
      const [used] = await tx
        .select({ key: objects.key })
        .from(objects)
        .where(or(eq(objects.backend, 's3'), eq(objects.previous, 's3')))
        .limit(1);
      if (used) throw new ApiProblem(409, 'move_to_local_first');
    }
    await setSetting('storage.s3', config, tx);
  }
  await setSetting('storage.backend', backend, tx);
}

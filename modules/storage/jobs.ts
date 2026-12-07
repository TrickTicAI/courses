import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../platform/db';
import { job } from '../../platform/jobs/definition';
import { objects } from './db/schema';
import { removeBytes } from './server/backend';
export const jobs = [
  job('storage.discard', z.object({ key: z.string() }), async ({ key }) => {
    await db().transaction(async (tx) => {
      const [row] = await tx.select().from(objects).where(eq(objects.key, key)).for('update');
      if (!row) return;
      await removeBytes(key, row.backend);
      if (row.previous) await removeBytes(key, row.previous);
      await tx.delete(objects).where(eq(objects.key, key));
    });
  }),
];

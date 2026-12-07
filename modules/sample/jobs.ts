import { z } from 'zod';
import { db } from '../../platform/db';
import { job } from '../../platform/jobs/definition';
import { sampleReceipts } from './db/schema';
export const jobs = [
  job('sample.receipt', z.object({ id: z.uuid() }), async ({ id }) => {
    await db().insert(sampleReceipts).values({ id }).onConflictDoNothing();
  }),
];

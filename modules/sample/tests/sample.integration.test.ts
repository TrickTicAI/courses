import { expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { enqueue, getBoss } from '../../../platform/jobs';
import { jobs } from '../jobs';
import { sampleReceipts } from '../db/schema';
it('commits the job with its transaction and applies its handler idempotently', async () => {
  const boss = await getBoss(),
    queue = 'sample.receipt';
  await boss.createQueue(queue);
  const id = randomUUID();
  await expect(
    db().transaction(async (tx) => {
      await enqueue(tx, queue, { id });
      throw Error('rollback');
    }),
  ).rejects.toThrow('rollback');
  expect(await boss.fetch(queue)).toHaveLength(0);
  await db().transaction((tx) => enqueue(tx, queue, { id }));
  const [item] = await boss.fetch(queue);
  await jobs[0].run(item.data);
  await jobs[0].run(item.data);
  expect(await db().select().from(sampleReceipts).where(eq(sampleReceipts.id, id))).toHaveLength(1);
  await boss.complete(queue, item.id);
});

import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { getPool } from '../../platform/db';
import { getBoss, stopBoss } from '../../platform/jobs';
// Run against the disposable Compose stack after the worker is healthy.
const boss = await getBoss(),
  queue = 'sample.receipt';
const receipt = crypto.randomUUID();
const invalid = { probe: crypto.randomUUID() };
try {
  const validId = await boss.send(queue, { id: receipt });
  const invalidId = await boss.send(queue, invalid, {
    retryLimit: 1,
    retryDelay: 0,
    retryBackoff: false,
  });
  assert(validId && invalidId);
  const deadline = AbortSignal.timeout(60000);
  while (true) {
    // pg-boss fails the job and inserts its dead letter in one commit. Read the
    // dead letter first and the source jobs afterwards so they never come from
    // a snapshot older than the dead-letter read.
    const dead = await boss.findJobs('platform.dead', { data: invalid });
    const valid = await boss.findJobs(queue, { id: validId });
    const failed = await boss.findJobs(queue, { id: invalidId });
    if (valid[0]?.state === 'completed' && dead.length) {
      assert.equal(failed[0]?.state, 'failed');
      assert.equal(failed[0]?.retryCount, 1);
      assert.equal(
        (await getPool().query('SELECT id FROM sample_receipts WHERE id=$1', [receipt])).rowCount,
        1,
      );
      console.log(
        'Built worker processed the sample and dead-lettered an invalid job after retry.',
      );
      break;
    }
    await delay(200, undefined, { signal: deadline });
  }
} finally {
  await stopBoss();
  await getPool().end();
}

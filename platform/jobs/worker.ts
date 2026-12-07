import { writeFile, rename } from 'node:fs/promises';
import { PgBoss } from 'pg-boss';
import { z } from 'zod';
import { bootstrap } from '../settings/bootstrap';
import { getPool } from '../db';
import { unseal } from '../settings/crypto';
import { emailMessage, sendEmail } from '../email';
import { job } from './definition';
import { moduleJobs } from './jobs.gen';

const boss = new PgBoss({ connectionString: bootstrap().DATABASE_URL });
boss.on('error', () => console.error(JSON.stringify({ event: 'worker_error' })));
await boss.start();
const workerId = crypto.randomUUID();
const heartbeat = '/tmp/courses-worker-health';
const jobs = [
  job('platform.email', z.object({ sealed: z.string() }), async ({ sealed }) => {
    const result = await sendEmail(emailMessage.parse(unseal('platform.email', sealed)));
    if (result.status !== 'sent') throw Error('Mail provider not configured');
  }),
  ...moduleJobs,
];
await boss.createQueue('platform.dead');
for (const handler of jobs) {
  await boss.createQueue(handler.name, {
    ...(handler.name === 'video.convert' ? {expireInSeconds: 4*3600, heartbeatSeconds:60} : {}),
    retryLimit: 4,
    retryDelay: 5,
    retryBackoff: true,
    deadLetter: 'platform.dead',
  });
  await boss.work(handler.name, async ([item]) => handler.run(item.data));
}
await boss.schedule('system.inspect', '17 * * * *', {});
// Each process proves its own polling loop by consuming a probe.
const probe = 'health-' + workerId;
await boss.createQueue(probe, { deleteAfterSeconds: 120 });
await boss.work(probe, async () => {
  await writeFile(heartbeat + '.tmp', String(Date.now()));
  await rename(heartbeat + '.tmp', heartbeat);
});
const sendProbe = () =>
  boss.send(probe, {}, { singletonKey: 'health', singletonSeconds: 10, expireInSeconds: 30 });
await sendProbe();
const timer = setInterval(
  () =>
    void sendProbe().catch(() => console.error(JSON.stringify({ event: 'probe_enqueue_error' }))),
  10000,
);
async function stop() {
  clearInterval(timer);
  await boss.offWork(probe);
  await boss.deleteQueue(probe);
  await boss.stop();
  await getPool().end();
}
process.once('SIGTERM', () => void stop());
process.once('SIGINT', () => void stop());

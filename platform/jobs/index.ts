import { PgBoss, fromDrizzle } from 'pg-boss';
import { sql } from 'drizzle-orm';
import { bootstrap } from '../settings/bootstrap';
import type { Transaction } from '../db';
let instance: Promise<PgBoss> | undefined;
export function getBoss() {
  if (!instance) {
    const boss = new PgBoss({
      connectionString: bootstrap().DATABASE_URL,
      supervise: false,
      schedule: false,
    });
    boss.on('error', () => console.error(JSON.stringify({ event: 'queue_error' })));
    instance = boss
      .start()
      .then(() => boss)
      .catch((error) => {
        instance = undefined;
        throw error;
      });
  }
  return instance;
}
export async function enqueue(tx: Transaction, name: string, payload: object, startAfter?: Date) {
  const boss = await getBoss();
  return boss.send(name, payload, { db: fromDrizzle(tx, sql), startAfter });
}

export async function stopBoss() {
  if (instance) await (await instance).stop();
  instance = undefined;
}

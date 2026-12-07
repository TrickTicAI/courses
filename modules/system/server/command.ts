import { readHealth } from './health';
import { getPool } from '../../../platform/db';
import en from '../messages/en.json';

try {
  const health = await readHealth();
  for (const [key, value] of Object.entries(health.statuses)) {
    const messages: Record<string, string> = en.status[key as keyof typeof en.status];
    console.log(en.labels[key as keyof typeof en.labels] + ': ' + (messages[value] ?? en.unknown));
  }
  process.exitCode = health.degraded ? 5 : 0;
} finally {
  await getPool().end();
}

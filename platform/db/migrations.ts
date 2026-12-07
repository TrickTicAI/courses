import { existsSync } from 'node:fs';
import path from 'node:path';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { drizzle } from 'drizzle-orm/node-postgres';
import { getPool } from './index';

function migrationsFolder() {
  const folder = [path.resolve('drizzle'), path.resolve('../../drizzle')].find((p) =>
    existsSync(p),
  );
  if (!folder) throw Error('Migration files are missing');
  return folder;
}
export async function migrateDatabase() {
  const client = await getPool().connect();
  try {
    // A session-level lock must live on the same physical connection as migrate().
    await client.query('SELECT pg_advisory_lock($1)', [1372034301]);
    await migrate(drizzle({ client }), { migrationsFolder: migrationsFolder() });
  } finally {
    // Destroying this one-shot connection also releases the lock on failure.
    client.release(true);
  }
}
let expected: ReturnType<typeof readMigrationFiles> | undefined;
export async function schemaReady() {
  try {
    expected ??= readMigrationFiles({ migrationsFolder: migrationsFolder() });
    const { rows } = await getPool().query<{ name: string; hash: string }>(
      'SELECT name,hash FROM drizzle.__drizzle_migrations ORDER BY name',
    );
    return (
      expected.length > 0 &&
      rows.length === expected.length &&
      expected.every((m, i) => m.name === rows[i].name && m.hash === rows[i].hash)
    );
  } catch {
    return false;
  }
}

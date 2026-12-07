import { getPool } from './index';
import { migrateDatabase, schemaReady } from './migrations';
import { waitForDatabase } from './reachable';
try {
  await waitForDatabase(() => getPool().query('SELECT 1'));
  await migrateDatabase();
  if (!(await schemaReady())) throw Error('Migration history does not match this build');
  console.log(JSON.stringify({ event: 'migrations_complete' }));
} finally {
  await getPool().end();
}

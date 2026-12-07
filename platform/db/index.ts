import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { bootstrap } from '../settings/bootstrap';
let pool: Pool | undefined;
export function getPool() {
  return (pool ??= new Pool({
    connectionString: bootstrap().DATABASE_URL,
    connectionTimeoutMillis: 5000,
  }));
}
export const db = () => drizzle({ client: getPool() });
export type Transaction = Parameters<Parameters<ReturnType<typeof db>['transaction']>[0]>[0];

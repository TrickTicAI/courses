import { Client } from 'pg';
import { randomUUID } from 'node:crypto';
import { afterAll, inject } from 'vitest';
const dbName = 'tc_test_' + randomUUID().replaceAll('-', '');
const adminUrl = process.env.TEST_DATABASE_URL!;
const admin = new Client({ connectionString: adminUrl });
await admin.connect();
await admin.query('CREATE DATABASE ' + dbName + ' TEMPLATE ' + inject('template'));
const url = new URL(adminUrl);
url.pathname = '/' + dbName;
Object.assign(process.env, {
  DATABASE_URL: url.href,
  APP_URL: 'http://localhost',
  SECRET_KEY: randomUUID() + randomUUID(),
});
afterAll(async () => {
  const { stopBoss } = await import('../jobs');
  await stopBoss();
  const { getPool } = await import('../db');
  await getPool().end();
  await admin.query('DROP DATABASE ' + dbName);
  await admin.end();
});

import { Client } from 'pg';
import { randomUUID } from 'node:crypto';
import type { TestProject } from 'vitest/node';
import { migrateDatabase } from '../db/migrations';
import { getPool } from '../db';
declare module 'vitest' {
  interface ProvidedContext {
    template: string;
  }
}
export default async function setup(project: TestProject) {
  const adminUrl = process.env.TEST_DATABASE_URL;
  if (!adminUrl) throw Error('Set TEST_DATABASE_URL to the task Postgres administrator database');
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  const template = 'tc_template_' + randomUUID().replaceAll('-', '');
  await admin.query('CREATE DATABASE ' + template);
  const cleanup = async () => {
    await admin.query('DROP DATABASE ' + template + ' WITH (FORCE)');
    await admin.end();
  };
  try {
    const url = new URL(adminUrl);
    url.pathname = '/' + template;
    Object.assign(process.env, {
      DATABASE_URL: url.href,
      APP_URL: 'http://localhost',
      SECRET_KEY: randomUUID() + randomUUID(),
    });
    await Promise.all([migrateDatabase(), migrateDatabase()]);
    await getPool().end();
    project.provide('template', template);
  } catch (error) {
    await cleanup();
    throw error;
  }
  return cleanup;
}

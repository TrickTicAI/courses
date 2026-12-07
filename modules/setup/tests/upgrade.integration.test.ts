import { expect, it } from 'vitest';
import { Client } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { mkdtemp, readdir, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

it('keeps an already-provisioned owner and a closed registration policy on upgrade', async () => {
  const root = path.resolve('drizzle');
  const baseline = await mkdtemp(path.join(tmpdir(), 'courses-previous-'));
  const admin = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  const name = 'setup_upgrade_' + crypto.randomUUID().replaceAll('-', '');
  await admin.connect();
  await admin.query('CREATE DATABASE ' + name);
  const url = new URL(process.env.TEST_DATABASE_URL!);
  url.pathname = '/' + name;
  const client = new Client({ connectionString: url.href });
  try {
    await client.connect();
    const folders = (await readdir(root)).sort();
    const boundary = folders.findIndex((folder) => folder.endsWith('_accounts_setup'));
    expect(boundary).toBeGreaterThan(0);
    for (const folder of folders.slice(0, boundary))
      await symlink(path.join(root, folder), path.join(baseline, folder), 'dir');
    const database = drizzle({ client });
    await migrate(database, { migrationsFolder: baseline });
    await client.query(
      "INSERT INTO users(id,name,email,role) VALUES ('legacy','Prior owner','prior@example.test','owner')",
    );
    await client.query("INSERT INTO settings(key,value) VALUES ('auth.signup',$1)", [
      JSON.stringify({ value: false }),
    ]);
    await migrate(database, { migrationsFolder: root });
    expect(
      (await client.query('SELECT completed_at FROM setup_installation')).rows[0].completed_at,
    ).toBeInstanceOf(Date);
    expect(
      (await client.query("SELECT value FROM settings WHERE key='settings.signupMode'")).rows[0]
        .value,
    ).toEqual({ value: 'invitation' });
    expect(
      (await client.query("SELECT value FROM settings WHERE key='auth.signup'")).rows[0].value,
    ).toEqual({ value: false });
  } finally {
    await client.end();
    await admin.query('DROP DATABASE ' + name + ' WITH (FORCE)');
    await admin.end();
    await rm(baseline, { recursive: true, force: true });
  }
  // Two full migration runs on a fresh database: allow for a busy shared host.
}, 120_000);

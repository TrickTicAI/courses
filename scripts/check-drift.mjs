import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const temp = mkdtempSync(path.join(os.tmpdir(), 'courses-drift-'));
try {
  const out = path.join(temp, 'drizzle');
  cpSync('drizzle', out, { recursive: true });
  const config = path.join(temp, 'config.mjs');
  writeFileSync(
    config,
    'export default ' +
      JSON.stringify({
        dialect: 'postgresql',
        schema: ['./platform/db/schema.ts', './modules/*/db/schema.ts'],
        out,
      }),
  );
  const baseline = readdirSync(out).sort().join();
  execFileSync('drizzle-kit', ['check', '--config', config], { stdio: 'inherit' });
  const output = execFileSync('drizzle-kit', ['generate', '--config', config], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  process.stdout.write(output);
  if (!output.includes('No schema changes') || readdirSync(out).sort().join() !== baseline)
    throw Error('Schema differs from the committed migrations');
} finally {
  rmSync(temp, { force: true, recursive: true });
}

import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, type Transaction } from '../db';
import { settings } from '../db/schema';
import { registry } from './registry.gen';
import { seal, unseal } from './crypto';
type Name = keyof typeof registry;
type Value<K extends Name> = z.output<(typeof registry)[K]['schema']>;
export async function getSetting<K extends Name>(
  key: K,
  database: ReturnType<typeof db> | Transaction = db(),
): Promise<Value<K>> {
  const spec = registry[key];
  const [row] = await database.select().from(settings).where(eq(settings.key, key));
  return spec.schema.parse(
    row
      ? spec.secret
        ? unseal(key, String(row.value))
        : (row.value as { value: unknown }).value
      : spec.defaultValue,
  ) as Value<K>;
}
export async function setSetting<K extends Name>(
  key: K,
  input: Value<K>,
  database: ReturnType<typeof db> | Transaction = db(),
) {
  const spec = registry[key],
    parsed = spec.schema.parse(input);
  // JSON null is a configuration value. Wrap public values to distinguish it from SQL NULL.
  const value = spec.secret ? seal(key, parsed) : { value: parsed };
  await database
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}

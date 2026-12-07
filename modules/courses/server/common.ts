import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { db, type Transaction } from '../../../platform/db';
import { courses, settings } from '../../../platform/db/schema';
import { eq } from 'drizzle-orm';
import { getSetting } from '../../../platform/settings';
import { coreSettings } from '../../../platform/settings/core';
import type { z } from 'zod';
import type { Locale } from './content';

export function reject(status: ContentfulStatusCode, message: string): never {
  throw new HTTPException(status, { message });
}
export function requireValue<T>(value: T | null | undefined, code = 'not_found'): T {
  if (value == null) reject(404, code);
  return value;
}
export async function language(value?: Locale) {
  return value ?? (await getSetting('site.locale'));
}
export type Reader = Transaction | ReturnType<typeof db>;
export async function lockCourse(tx: Transaction, courseId: string) {
  const [row] = await tx
    .select()
    .from(courses)
    .where(eq(courses.id, courseId))
    .for('no key update');
  return requireValue(row);
}

/** Use the business connection while it holds row locks; the public site settings are unsealed. */
export async function siteSetting<K extends 'site.name' | 'site.brandColor' | 'site.locale'>(
  tx: Transaction,
  key: K,
) {
  const spec = coreSettings[key];
  const [row] = await tx
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, key));
  return spec.schema.parse(
    row ? (row.value as { value: unknown }).value : spec.defaultValue,
  ) as z.output<(typeof coreSettings)[K]['schema']>;
}
export const readSnapshot = <T>(read: (tx: Transaction) => Promise<T>) =>
  db().transaction(read, { isolationLevel: 'repeatable read', accessMode: 'read only' });

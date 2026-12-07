import { asc, inArray } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { courses, user } from '../../../platform/db/schema';

/** Courses an invitation can grant, for the admin's invitation form. */
export function courseChoices() {
  return db().select({ id: courses.id, title: courses.title }).from(courses).orderBy(asc(courses.title));
}

/** Display names for the people in the activity log. */
export async function namesOf(ids: string[]) {
  if (!ids.length) return {};
  const rows = await db().select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, ids));
  return Object.fromEntries(rows.map((r) => [r.id, r.name]));
}

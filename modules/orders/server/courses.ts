import { asc } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { courses } from '../../../platform/db/schema';

/** Course names for the order filters. Read-only on the spine. */
export async function courseChoices() {
  return db()
    .select({ id: courses.id, title: courses.title })
    .from(courses)
    .orderBy(asc(courses.title), asc(courses.id));
}

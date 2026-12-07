import { asc, ilike, or } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { user } from '../../../platform/db/schema';

const escape = (s: string) => s.replace(/[\\%_]/g, (c) => '\\' + c);

/** Accounts matching a name or email fragment, for an administrator choosing one recipient. */
export async function findPeople(query: string) {
  const pattern = '%' + escape(query) + '%';
  return db()
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(or(ilike(user.name, pattern), ilike(user.email, pattern)))
    .orderBy(asc(user.name), asc(user.email))
    .limit(10);
}

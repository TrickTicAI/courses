import { and, eq } from 'drizzle-orm';
import { db, type Transaction } from '../../../platform/db';
import { courses } from '../../../platform/db/schema';
import { getSetting } from '../../../platform/settings';
import { CommerceError, minorUnits, type Currency } from '../../orders';
import { billingPrices } from '../db/schema';
export async function coursePrice(
  courseId: string,
  admin = false,
  database: Transaction | ReturnType<typeof db> = db(),
  defaultCurrency?: string,
) {
  const [row] = await database
    .select({
      courseId: courses.id,
      title: courses.title,
      amountMinor: billingPrices.amountMinor,
      currency: billingPrices.currency,
    })
    .from(courses)
    .leftJoin(billingPrices, eq(courses.id, billingPrices.courseId))
    .where(and(eq(courses.id, courseId), admin ? undefined : eq(courses.status, 'published')));
  if (!row) throw new CommerceError(404, 'course_not_found');
  return {
    ...row,
    amountMinor: row.amountMinor ?? 0,
    currency: row.currency ?? defaultCurrency ?? (await getSetting('site.currency')),
  };
}
export async function savePrice(courseId: string, amount: string, currency: Currency) {
  await coursePrice(courseId, true);
  const value = { amountMinor: minorUnits(amount, currency), currency };
  await db()
    .insert(billingPrices)
    .values({ courseId, ...value })
    .onConflictDoUpdate({ target: billingPrices.courseId, set: value });
  return { courseId, ...value };
}

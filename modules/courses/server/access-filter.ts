import { and, eq, gt, isNull, or, sql } from 'drizzle-orm';
import { enrolments } from '../../../platform/db/schema';
import { db } from '../../../platform/db';
import type { Reader } from './common';
export const activeGrant = () =>
  and(
    eq(enrolments.status, 'active'),
    or(isNull(enrolments.expiresAt), gt(enrolments.expiresAt, sql`now()`)),
  );
export async function hasCourseAccess(userId: string, courseId: string, reader: Reader = db()) {
  const [grant] = await reader
    .select({ id: enrolments.id })
    .from(enrolments)
    .where(and(eq(enrolments.userId, userId), eq(enrolments.courseId, courseId), activeGrant()));
  return !!grant;
}
export async function activeEnrolments(reader: Reader, courseId: string) {
  return (
    await reader
      .select({ id: enrolments.userId })
      .from(enrolments)
      .where(and(eq(enrolments.courseId, courseId), activeGrant()))
  ).map((r) => r.id);
}

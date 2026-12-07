import { sql } from 'drizzle-orm';
import { db, type Transaction } from '../../../platform/db';
/** Transaction-aware double for the courses module while it is absent from a checkout. */
export const metricsFixture = {
  enrolments: 4,
  activeLearners: 3,
  completions: 1,
  courses: [],
  lessons: [],
};
export const grantFixture = {
  async hasCourseAccess(
    userId: string,
    courseId: string,
    database: Transaction | ReturnType<typeof db> = db(),
  ) {
    const result = await database.execute(
      sql`select 1 from billing_fixture_grants where user_id=${userId} and course_id=${courseId} and (expires_at is null or expires_at>now()) limit 1`,
    );
    return !Array.isArray(result) && result.rows.length > 0;
  },
  async grantCourseAccess(
    tx: Transaction,
    g: { courseId: string; userId: string; source: string; expiresAt?: Date | null },
  ) {
    await tx.execute(
      sql`insert into billing_fixture_grants(user_id,course_id,source,expires_at) values(${g.userId},${g.courseId},${g.source},${g.expiresAt?.toISOString() ?? null}) on conflict (user_id,course_id,source) do update set expires_at=excluded.expires_at`,
    );
  },
  async revokeCourseAccess(
    tx: Transaction,
    g: { courseId: string; userId: string; source: string },
  ) {
    await tx.execute(
      sql`delete from billing_fixture_grants where user_id=${g.userId} and course_id=${g.courseId} and source=${g.source}`,
    );
  },
  async getLearningMetrics() {
    return metricsFixture;
  },
};

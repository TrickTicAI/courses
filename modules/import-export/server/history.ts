import { desc, eq, like, sql } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { auditLog, courses, user } from '../../../platform/db/schema';

/** The latest imports (learners and courses) with who ran them, for the page's history. */
export async function recentImports(limit = 6) {
  const rows = await db()
    .select({
      id: auditLog.id,
      action: auditLog.action,
      subject: auditLog.subject,
      at: auditLog.createdAt,
      who: user.name,
      course: courses.title,
    })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .leftJoin(courses, sql`${courses.id}::text = ${auditLog.subject}`)
    .where(like(auditLog.action, 'import-export.%'))
    .orderBy(desc(auditLog.createdAt))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    kind: r.action === 'import-export.course' ? ('course' as const) : ('learners' as const),
    count: Number(r.subject) || 0,
    course: r.course,
    who: r.who,
    at: r.at.toISOString(),
  }));
}

import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { auditLog, user } from '../../../platform/db/schema';
import { administrative } from '../../accounts';
import { erasureRequests } from '../db/schema';

/** The deletion requests waiting for the team (admins see learners only), oldest worries first, and what was done lately. */
export function erasureQueue(headers: Headers) {
  return administrative(headers, false, async (tx, actor) => {
    const waiting = await tx
      .select({ id: user.id, name: user.name, email: user.email, role: user.role, requestedAt: erasureRequests.requestedAt })
      .from(erasureRequests)
      .innerJoin(user, eq(user.id, erasureRequests.userId))
      .where(actor.role === 'owner' ? undefined : eq(user.role, 'learner'))
      .orderBy(desc(erasureRequests.requestedAt));
    const about = alias(user, 'about');
    const recent = await tx
      .select({ id: auditLog.id, action: auditLog.action, at: auditLog.createdAt, who: user.name, about: about.name })
      .from(auditLog)
      .leftJoin(user, eq(user.id, auditLog.actorId))
      .leftJoin(about, eq(about.id, auditLog.subject))
      .where(and(sql`${auditLog.action} in ('privacy.export', 'privacy.delete')`, gt(auditLog.createdAt, sql`now() - interval '90 days'`)))
      .orderBy(desc(auditLog.createdAt))
      .limit(6);
    return {
      waiting: waiting.map((w) => ({ ...w, requestedAt: w.requestedAt.toISOString() })),
      recent: recent.map((r) => ({ ...r, at: r.at.toISOString() })),
    };
  });
}

/** The newest accounts this person may act for (admins: learners only), for the search's first view. */
export function newestPeople(headers: Headers, limit = 6) {
  return administrative(headers, false, (tx, actor) =>
    tx
      .select({ id: user.id, name: user.name, email: user.email, role: user.role })
      .from(user)
      .where(actor.role === 'owner' ? undefined : eq(user.role, 'learner'))
      .orderBy(desc(user.createdAt))
      .limit(limit),
  );
}

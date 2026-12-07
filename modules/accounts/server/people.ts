import { and, asc, count, desc, eq, ilike, inArray, isNull, max, or, sql, type SQL } from 'drizzle-orm';
import { groupMembers } from '../../groups';
import { courses, enrolments, session, user } from '../../../platform/db/schema';
import { invitations } from '../db/schema';
import { administrative } from './identity';
import type { Role } from './model';

export const peopleViews = ['all', 'learners', 'team', 'unconfirmed', 'deactivated'] as const;
export type PeopleView = (typeof peopleViews)[number];

const viewWhere: Record<PeopleView, SQL | undefined> = {
  all: undefined,
  learners: and(eq(user.role, 'learner'), eq(user.banned, false)),
  team: and(inArray(user.role, ['owner', 'admin', 'instructor']), eq(user.banned, false)),
  unconfirmed: and(eq(user.emailVerified, false), eq(user.banned, false)),
  deactivated: eq(user.banned, true),
};

export interface PersonRow {
  id: string;
  name: string;
  email: string;
  role: Role;
  emailVerified: boolean;
  banned: boolean;
  twoFactorEnabled: boolean;
  createdAt: string;
  lastSeen: string | null;
  courses: number;
}

/**
 * The People page in one read: a page of people in a saved view (with search and group), each
 * view's count for the tabs, the summary figures, and the open person's courses.
 */
export function peopleDesk(
  headers: Headers,
  input: { search?: string; view: PeopleView; groupId?: string; limit: number; offset: number; open?: string },
) {
  return administrative(headers, false, async (tx) => {
    const term = input.search && '%' + input.search.replace(/[\\%_]/g, '\\$&') + '%';
    const base = and(
      term ? or(ilike(user.name, term), ilike(user.email, term)) : undefined,
      input.groupId
        ? inArray(user.id, tx.select({ id: groupMembers.userId }).from(groupMembers).where(eq(groupMembers.groupId, input.groupId)))
        : undefined,
    );
    const where = and(base, viewWhere[input.view]);
    const active = tx
      .select({ userId: enrolments.userId, n: count().as('n') })
      .from(enrolments)
      .where(eq(enrolments.status, 'active'))
      .groupBy(enrolments.userId)
      .as('active');
    const seen = tx
      .select({ userId: session.userId, at: max(session.updatedAt).as('at') })
      .from(session)
      .groupBy(session.userId)
      .as('seen');
    const rows = await tx
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        emailVerified: user.emailVerified,
        banned: user.banned,
        twoFactorEnabled: user.twoFactorEnabled,
        createdAt: user.createdAt,
        lastSeen: seen.at,
        courses: active.n,
      })
      .from(user)
      .leftJoin(active, eq(active.userId, user.id))
      .leftJoin(seen, eq(seen.userId, user.id))
      .where(where)
      .orderBy(desc(user.createdAt), asc(user.email))
      .limit(input.limit)
      .offset(input.offset);
    const n = (filter: SQL | undefined) => sql<number>`count(*) filter (where ${filter ?? sql`true`})`.mapWith(Number);
    const [views] = await tx
      .select({
        all: count(),
        learners: n(viewWhere.learners),
        team: n(viewWhere.team),
        unconfirmed: n(viewWhere.unconfirmed),
        deactivated: n(viewWhere.deactivated),
      })
      .from(user)
      .where(base);
    const [figures] = await tx
      .select({
        learners: n(viewWhere.learners),
        team: n(viewWhere.team),
        unconfirmed: n(viewWhere.unconfirmed),
        newThisMonth: n(and(viewWhere.learners, sql`${user.createdAt} > now() - interval '30 days'`)),
      })
      .from(user);
    const [waiting] = await tx
      .select({ n: count() })
      .from(invitations)
      .where(and(isNull(invitations.usedAt), isNull(invitations.revokedAt), sql`${invitations.expiresAt} > now()`));
    const openId = input.open ?? rows[0]?.id;
    const openCourses = openId
      ? await tx
          .select({ id: courses.id, title: courses.title })
          .from(enrolments)
          .innerJoin(courses, eq(courses.id, enrolments.courseId))
          .where(and(eq(enrolments.userId, openId), eq(enrolments.status, 'active')))
          .orderBy(courses.title)
      : [];
    const items: PersonRow[] = rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      lastSeen: r.lastSeen ? new Date(r.lastSeen).toISOString() : null,
      courses: Number(r.courses ?? 0),
    }));
    return {
      items,
      total: input.view === 'all' ? views.all : views[input.view],
      views,
      figures: { ...figures, waiting: waiting.n },
      openCourses,
    };
  });
}

/** The people who manage the school (owners and admins) and whether each has set up a second sign-in step. */
export function teamSecondStep(headers: Headers) {
  return administrative(headers, true, (tx) =>
    tx
      .select({ id: user.id, name: user.name, email: user.email, role: user.role, on: user.twoFactorEnabled })
      .from(user)
      .where(and(inArray(user.role, ['owner', 'admin']), eq(user.banned, false)))
      .orderBy(asc(user.name)),
  );
}

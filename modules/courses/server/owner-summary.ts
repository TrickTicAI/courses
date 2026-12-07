import { and, desc, eq, inArray, max, min, sql } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { enrolments, lessons, sections, user } from '../../../platform/db/schema';
import { notifications } from '../db/schema';
import { activeGrant } from './access-filter';
import { localized, type Locale, type TextCopy } from './content';

/** Read-only figures for the owner's course list: the size of each course and who learns in it. */
export async function courseListFigures(courseIds: string[]) {
  const size = new Map<string, { chapters: number; lessons: number; learners: number; newLearners: number }>();
  if (!courseIds.length) return { size, learners: 0, newLearners: 0 };
  const [shape, people, [all]] = await Promise.all([
    db()
      .select({
        courseId: sections.courseId,
        chapters: sql<number>`count(distinct ${sections.id})::int`,
        lessons: sql<number>`count(${lessons.id})::int`,
      })
      .from(sections)
      .leftJoin(lessons, eq(lessons.sectionId, sections.id))
      .where(inArray(sections.courseId, courseIds))
      .groupBy(sections.courseId),
    db()
      .select({
        courseId: enrolments.courseId,
        learners: sql<number>`count(*)::int`,
        recent: sql<number>`count(*) filter (where ${enrolments.createdAt} > now() - interval '30 days')::int`,
      })
      .from(enrolments)
      .where(and(inArray(enrolments.courseId, courseIds), activeGrant()))
      .groupBy(enrolments.courseId),
    db()
      .select({
        learners: sql<number>`count(distinct ${enrolments.userId})::int`,
        recent: sql<number>`count(distinct ${enrolments.userId}) filter (where ${enrolments.createdAt} > now() - interval '30 days')::int`,
      })
      .from(enrolments)
      .where(and(inArray(enrolments.courseId, courseIds), activeGrant())),
  ]);
  for (const id of courseIds) size.set(id, { chapters: 0, lessons: 0, learners: 0, newLearners: 0 });
  for (const row of shape) Object.assign(size.get(row.courseId)!, { chapters: row.chapters, lessons: row.lessons });
  for (const row of people) Object.assign(size.get(row.courseId)!, { learners: row.learners, newLearners: row.recent });
  return { size, learners: all?.learners ?? 0, newLearners: all?.recent ?? 0 };
}

export type SentAnnouncement = {
  id: string;
  title: string;
  languages: Locale[];
  sentAt: string;
  recipients: number;
  read: number;
};

/** Announcements already sent, newest first: one row per send, with how many received and read it. */
export async function sentAnnouncements(lang: Locale, limit = 20): Promise<SentAnnouncement[]> {
  const rows = await db()
    .select({
      reference: notifications.reference,
      titles: sql<TextCopy>`(array_agg(${notifications.titles}))[1]`,
      locale: sql<Locale>`(array_agg(${notifications.locale}))[1]`,
      sentAt: min(notifications.createdAt),
      last: max(notifications.createdAt),
      recipients: sql<number>`count(*)::int`,
      read: sql<number>`count(${notifications.readAt})::int`,
    })
    .from(notifications)
    .where(eq(notifications.type, 'announcement'))
    .groupBy(notifications.reference)
    .orderBy(desc(max(notifications.createdAt)))
    .limit(limit);
  return rows.map((r) => ({
    id: r.reference,
    title: localized(r.titles, lang, r.locale) ?? '',
    languages: Object.keys(r.titles ?? {}) as Locale[],
    sentAt: (r.sentAt ?? new Date()).toISOString(),
    recipients: r.recipients,
    read: r.read,
  }));
}


/** Who an announcement can reach today: every account, and the people learning in at least one course. */
export async function announcementReach() {
  const [[accounts], [learners]] = await Promise.all([
    db().select({ count: sql<number>`count(*)::int` }).from(user),
    db()
      .select({ count: sql<number>`count(distinct ${enrolments.userId})::int` })
      .from(enrolments)
      .where(activeGrant()),
  ]);
  return { accounts: accounts?.count ?? 0, learners: learners?.count ?? 0 };
}

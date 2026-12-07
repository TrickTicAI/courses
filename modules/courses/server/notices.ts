import { and, desc, eq, isNull, count } from 'drizzle-orm';
import { messages } from '../../../platform/i18n/messages.gen';
import { db, type Transaction } from '../../../platform/db';
import { user } from '../../../platform/db/schema';
import { enqueue } from '../../../platform/jobs';
import { notifications, type NoticeType } from '../db/schema';
import { groupRoster } from '../../groups';
import { accepts } from '../../notifications';
import { getAccountLocale } from '../../accounts';
import { activeEnrolments } from './access-filter';
import { localized, type Locale, type TextCopy } from './content';
import { lockCourse, requireValue } from './common';
export async function notify(
  tx: Transaction,
  input: {
    userId: string;
    type: NoticeType;
    key: string;
    titles: TextCopy;
    reference: string;
    locale: Locale;
  },
) {
  if (input.type === 'unlock' || input.type === 'reviewed' || input.type === 'reply') {
    if (!(await accepts(tx, input.userId, input.type))) return;
    input = { ...input, locale: await getAccountLocale(input.userId, tx) };
  }
  const [row] = await tx
    .insert(notifications)
    .values(input)
    .onConflictDoNothing()
    .returning({ id: notifications.id });
  if (row) await enqueue(tx, 'courses.notification-email', { id: row.id });
}
export async function audience(tx: Transaction, courseId: string | null, single?: string) {
  if (courseId) return activeEnrolments(tx, courseId);
  return (
    await tx
      .select({ id: user.id })
      .from(user)
      .where(single ? eq(user.id, single) : undefined)
  ).map((u) => u.id);
}
export async function announce(
  input: { id: string; titles: TextCopy; courseId?: string; userId?: string; groupId?: string },
  lang: Locale,
) {
  return db().transaction(async (tx) => {
    if (input.courseId) {
      await lockCourse(tx, input.courseId);
    }
    const recipients = input.groupId
      ? (await groupRoster(tx, input.groupId)).map((p) => p.id)
      : await audience(tx, input.courseId ?? null, input.userId);
    if (input.userId) requireValue(recipients[0]);
    for (const userId of recipients)
      await notify(tx, {
        userId,
        type: 'announcement',
        key: 'announcement:' + input.id,
        titles: input.titles,
        reference: input.id,
        locale: lang,
      });
    return { recipients: recipients.length };
  });
}
/** How many of the person's notifications are neither read nor dismissed: the bell's count. */
export async function unreadNotices(userId: string) {
  const [total] = await db()
    .select({ unread: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.dismissedAt), isNull(notifications.readAt)));
  return total.unread;
}
export async function listNotices(userId: string, lang: Locale, limit: number, offset: number) {
  const where = and(eq(notifications.userId, userId), isNull(notifications.dismissedAt));
  const rows = await db()
    .select()
    .from(notifications)
    .where(where)
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(limit)
    .offset(offset);
  const [total] = await db()
    .select({ unread: count() })
    .from(notifications)
    .where(and(where, isNull(notifications.readAt)));
  return {
    unread: total.unread,
    items: rows.map((n) => ({
      id: n.id,
      type: n.type,
      title: localized(n.titles, lang, n.locale) ?? '',
      reference: n.reference,
      read: !!n.readAt,
      createdAt: n.createdAt.toISOString(),
      mailStatus: n.mailStatus,
    })),
  };
}
export async function markNotice(userId: string, id: string, dismiss: boolean) {
  const [row] = await db()
    .update(notifications)
    .set(dismiss ? { dismissedAt: new Date() } : { readAt: new Date() })
    .where(and(eq(notifications.userId, userId), eq(notifications.id, id)))
    .returning({ id: notifications.id });
  requireValue(row);
}
/**
 * The bell's pop-up: the newest few notifications as ready sentences in the reader's language,
 * each with where it leads, plus the unread count.
 */
export async function latestNotices(userId: string, lang: Locale, limit = 5) {
  const { items, unread } = await listNotices(userId, lang, limit, 0);
  const copy = messages[lang].courses.notifications;
  const summaries: Partial<Record<NoticeType, string>> = copy.summaries;
  const target = (n: (typeof items)[number]) =>
    n.type === 'access'
      ? `/${lang}/my-courses`
      : n.type === 'certificate'
        ? `/${lang}/certificates`
        : n.type === 'reminder'
          ? `/${lang}/events`
          : n.type === 'unlock' || n.type === 'reviewed' || n.type === 'reply'
            ? `/${lang}/learn/${n.reference}`
            : null;
  return {
    unread,
    items: items.map((n) => ({
      id: n.id,
      kind: copy.types[n.type],
      // A name alone (a course, a lesson) gets its sentence; a reply or an announcement is its own message.
      text: summaries[n.type]?.replace('{title}', () => `\u2068${n.title}\u2069`) ?? n.title,
      href: target(n),
      read: n.read,
      // Opening one from the pop-up marks it read, as the notifications page's Open does.
      markRead: `/api/courses/notifications/${n.id}`,
      createdAt: n.createdAt,
    })),
  };
}

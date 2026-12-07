import { z } from '@hono/zod-openapi';
import { and, eq, isNull, lte, or, sql } from 'drizzle-orm';
import { fromDrizzle } from 'pg-boss';
import { db, type Transaction } from '../../../platform/db';
import { courses, enrolments } from '../../../platform/db/schema';
import { getBoss } from '../../../platform/jobs';
import { events } from '../db/schema';
import { activeGrant, hasCourseAccess } from './access-filter';
import { audience, notify } from './notices';
import { id, httpsUrl, textCopy, localized, type Locale } from './content';
import { language, siteSetting, requireValue, reject } from './common';
export const eventInput = z.object({
  courseId: id.nullable(),
  titles: textCopy.refine((c) => !!(c.en || c.he)),
  url: httpsUrl,
  startsAt: z.iso.datetime({ offset: true }),
  durationMinutes: z.int().min(1).max(1440),
  intervalDays: z.int().min(1).max(365),
  occurrences: z.int().min(1).max(52),
  reminderMinutes: z.int().min(0).max(10080),
});
type Event = typeof events.$inferSelect;
const occurrence = (e: Event, n: number) => new Date(+e.startsAt + n * e.intervalDays * 86400000);
const until = (e: Event, start: Date) => new Date(+start + e.durationMinutes * 60000);
async function schedule(tx: Transaction, e: Event) {
  const boss = await getBoss();
  for (let n = 0; n < e.occurrences; n++) {
    const start = occurrence(e, n);
    if (+start <= Date.now()) continue;
    await boss.send(
      'courses.event-reminder',
      { id: e.id, version: e.version, n },
      { startAfter: new Date(+start - e.reminderMinutes * 60000), db: fromDrizzle(tx, sql) },
    );
  }
}
export function saveEvent(
  input: z.infer<typeof eventInput>,
  update?: { id: string; version: number },
) {
  return db().transaction(async (tx) => {
    const values = {
      ...input,
      startsAt: new Date(input.startsAt),
      version: (update?.version ?? 0) + 1,
    };
    const [row] = update
      ? await tx
          .update(events)
          .set(values)
          .where(and(eq(events.id, update.id), eq(events.version, update.version)))
          .returning()
      : await tx.insert(events).values(values).returning();
    if (!row) reject(409, 'stale_version');
    await schedule(tx, row);
    return { id: row.id, version: row.version };
  });
}
export async function deleteEvent(id: string, version: number) {
  if (
    !(
      await db()
        .delete(events)
        .where(and(eq(events.id, id), eq(events.version, version)))
        .returning({ id: events.id })
    ).length
  )
    reject(409, 'stale_version');
}
export async function adminEvents() {
  return (await db().select().from(events).orderBy(events.startsAt)).map((e) => ({
    ...e,
    startsAt: e.startsAt.toISOString(),
  }));
}
export async function runReminder(
  { id, version, n }: { id: string; version: number; n: number },
  now = new Date(),
) {
  return db().transaction(async (tx) => {
    const [e] = await tx.select().from(events).where(eq(events.id, id)).for('update');
    if (!e || version !== e.version || n < 0 || n >= e.occurrences) return;
    const start = occurrence(e, n);
    if (+now < +start - e.reminderMinutes * 60000 || +now >= +until(e, start)) return;
    if (e.courseId) {
      const [course] = await tx.select().from(courses).where(eq(courses.id, e.courseId));
      if (course?.status !== 'published') return;
    }
    const locale = await siteSetting(tx, 'site.locale');
    for (const userId of await audience(tx, e.courseId))
      await notify(tx, {
        userId,
        type: 'reminder',
        key: ['reminder', id, +start].join(':'),
        reference: id,
        titles: e.titles,
        locale,
      });
  });
}
export async function calendar(userId: string | undefined, from: Date, to: Date, lang: Locale) {
  if (!(from < to) || +to - +from > 366 * 86400000) reject(400, 'invalid_range');
  const enrolled = userId
    ? db()
        .select({ id: enrolments.courseId })
        .from(enrolments)
        .innerJoin(courses, eq(courses.id, enrolments.courseId))
        .where(and(eq(enrolments.userId, userId), activeGrant(), eq(courses.status, 'published')))
    : null;
  const rows = await db()
    .select()
    .from(events)
    .where(
      and(
        lte(events.startsAt, to),
        or(
          isNull(events.courseId),
          enrolled ? sql`${events.courseId} in (${enrolled})` : undefined,
        ),
        sql`${events.startsAt} + (${events.occurrences}-1)*${events.intervalDays}*interval '1 day' + ${events.durationMinutes}*interval '1 minute' > ${from.toISOString()}::timestamptz`,
      ),
    );
  const fallback = await language(),
    items = [];
  for (const e of rows)
    for (let n = 0; n < e.occurrences; n++) {
      const start = occurrence(e, n),
        end = until(e, start);
      if (start < to && end > from)
        items.push({
          id: e.id,
          n,
          courseId: e.courseId,
          title: localized(e.titles, lang, fallback)!,
          url: e.url,
          startsAt: start.toISOString(),
          endsAt: end.toISOString(),
        });
    }
  return items.sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id));
}
const stamp = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
function fold(line: string) {
  let bytes = 0,
    result = '';
  for (const char of line) {
    const length = Buffer.byteLength(char);
    if (bytes + length > 75) {
      result += '\r\n ';
      bytes = 1;
    }
    result += char;
    bytes += length;
  }
  return result;
}
export async function calendarFile(id: string, userId: string | undefined, lang: Locale) {
  const [row] = await db().select().from(events).where(eq(events.id, id));
  const e = requireValue(row);
  if (e.courseId) {
    const [c] = await db().select().from(courses).where(eq(courses.id, e.courseId));
    if (c?.status !== 'published' || !userId || !(await hasCourseAccess(userId, e.courseId)))
      reject(404, 'not_found');
  }
  const title = localized(e.titles, lang, await language())!
    .replaceAll('\\', '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replaceAll(',', '\\,')
    .replaceAll(';', '\\;');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TrickTic//Courses//EN',
    'BEGIN:VEVENT',
    'UID:' + id + '@courses',
    'DTSTAMP:' + stamp(new Date()),
    'SEQUENCE:' + e.version,
    'DTSTART:' + stamp(e.startsAt),
    'DTEND:' + stamp(until(e, e.startsAt)),
    ...(e.occurrences > 1
      ? ['RRULE:FREQ=DAILY;INTERVAL=' + e.intervalDays + ';COUNT=' + e.occurrences]
      : []),
    'SUMMARY:' + title,
    'URL:' + new URL(e.url).href,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n');
}

/**
 * The sessions of these courses (and, with `open`, the school-wide ones) that end after `from` and
 * start before `to`, soonest first: the teaching home's "needs you today". Read-only.
 */
export async function teachingSessions(courseIds: string[], open: boolean, from: Date, to: Date, lang: Locale) {
  const scope = [
    ...(courseIds.length ? [sql`${events.courseId} in (${sql.join(courseIds.map((c) => sql`${c}`), sql`, `)})`] : []),
    ...(open ? [isNull(events.courseId)] : []),
  ];
  if (!scope.length) return [];
  const rows = await db()
    .select()
    .from(events)
    .where(and(lte(events.startsAt, to), or(...scope)));
  const fallback = await language(),
    items = [];
  for (const e of rows)
    for (let n = 0; n < e.occurrences; n++) {
      const start = occurrence(e, n),
        end = until(e, start);
      if (start < to && end > from)
        items.push({ id: e.id, n, courseId: e.courseId, title: localized(e.titles, lang, fallback)!, url: e.url, startsAt: start, endsAt: end });
    }
  return items.sort((a, b) => +a.startsAt - +b.startsAt);
}

import { adminEvents } from '../../server/events';
import { listCourses } from '../../server/curriculum';
import { AdminFrame } from '../../../../platform/frame/admin';
import { pageLocale, requireAdmin, staticMetadata } from '../lib/server';
import { EventManager } from './events-client';

type Props = { params: Promise<{ locale: string }> };

export function generateMetadata({ params }: Props) {
  return staticMetadata(params, 'adminEvents', '/admin/events', false);
}

export default async function AdminEventsPage({ params }: Props) {
  const locale = await pageLocale(params);
  await requireAdmin(locale, '/admin/events');
  const [series, courses] = await Promise.all([adminEvents(), listCourses(locale, true)]);
  return (
    <AdminFrame locale={locale} path="/admin/events">
      <EventManager
          locale={locale}
          initial={series.map((e) => ({
            id: e.id,
            version: e.version,
            courseId: e.courseId,
            titles: e.titles,
            url: e.url,
            startsAt: e.startsAt,
            durationMinutes: e.durationMinutes,
            intervalDays: e.intervalDays,
            occurrences: e.occurrences,
            reminderMinutes: e.reminderMinutes,
          }))}
          courses={courses.map((c) => ({ id: c.id, title: c.title }))}
          now={new Date().toISOString()}
        />
    </AdminFrame>
  );
}
